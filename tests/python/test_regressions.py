import csv
import importlib
from unittest.mock import patch
import pytest
from fetchers.common import SourceError
from fetchers import crossref_fetcher, openalex_fetcher, semantic_scholar_fetcher
from utils.dedupe import merge_records
from utils.exporter import export_csv
from utils.mla_formatter import format_mla_citation
from littools.search import search_all, search_openalex
from notes.auto_notes import build_prompt, slugify, generate_note_for_record

def test_blank_doi_does_not_erase_unrelated_papers():
    assert len(merge_records([{'title':'One','doi':''},{'title':'Two','doi':''}])) == 2

def test_duplicate_doi_preserves_sources():
    result = merge_records([{'doi':'https://doi.org/10.1/ABC','source':'openalex'}, {'doi':'10.1/abc','source':'crossref'}])
    assert len(result) == 1
    assert result[0]['sources'] == ['openalex','crossref']

def test_conflicting_dois_are_not_fuzzy_merged():
    assert len(merge_records([{'doi':'10.1/a','title':'Same'},{'doi':'10.1/b','title':'Same'}])) == 2

def test_current_openalex_field_and_bound():
    data={'results':[{'title':'Fixture','primary_location':{'source':{'display_name':'Fixture journal'}}}]}
    with patch('fetchers.common.get_json',return_value=data) as mock:
        result=search_openalex('fictional',100)
    assert result[0]['venue']=='Fixture journal'
    assert mock.call_args.kwargs['params']['per_page'] == 100

def test_later_page_error_keeps_partial_results():
    data={'results':[{'title':'Fixture'}]}
    with patch('fetchers.common.get_json',side_effect=[data,SourceError('OpenAlex','test failure')]), patch('time.sleep'):
        with pytest.raises(SourceError) as caught:
            openalex_fetcher.search_works('fictional',per_page=1,max_results=2)
    assert len(caught.value.partial)==1

def test_s2_doi_and_unknown_oa():
    with patch('fetchers.common.get_json',return_value={'data':[{'externalIds':{'DOI':'10.1/ABC'}}]}):
        result=semantic_scholar_fetcher.search_works('fixture')
    assert result[0]['doi']=='10.1/abc'
    assert result[0]['is_oa'] is None

def test_crossref_created_date_is_not_publication_year():
    with patch('fetchers.common.get_json',return_value={'message':{'items':[{'title':['Fixture'],'created':{'date-parts':[[2025]]},'abstract':'copyrighted text'}]}}):
        row=crossref_fetcher.search_works('fixture')[0]
    assert row['year'] is None and row['is_oa'] is None and row['abstract']==''

def test_search_all_reports_partial_source_failure():
    with patch('littools.search.search_openalex',side_effect=SourceError('OpenAlex','unavailable')), patch('littools.search.search_crossref',return_value=[{'title':'fixture'}]), patch('littools.search.search_semanticscholar',return_value=[]):
        result=search_all('fixture')
    assert result['crossref'] and result.errors['openalex']

def test_invalid_limits_fail_before_network():
    for limit in [0,-1,501,True]:
        with pytest.raises(ValueError): search_openalex('test',limit)

def test_csv_formula_escaping(tmp_path):
    path=tmp_path/'result.csv';export_csv([{'title':'=HYPERLINK("test")','authors':' @SUM(A1)'}],path)
    with path.open() as f: row=next(csv.DictReader(f))
    assert row['title'].startswith("'=") and row['authors'].startswith("' ")

def test_notes_never_request_title_based_findings():
    prompt=build_prompt({'title':'Fixture paper'},None)
    assert 'Please infer from title' not in prompt
    assert 'unknown' in prompt and 'Never invent' in prompt
    assert slugify('文学研究') != 'untitled'

def test_llm_failure_does_not_write_note(tmp_path):
    with patch('notes.auto_notes.call_llm',side_effect=RuntimeError('failed')):
        with pytest.raises(RuntimeError):generate_note_for_record({'title':'Fixture'},None,tmp_path)
    assert not list(tmp_path.glob('*.md'))

def test_citation_draft_keeps_year_and_doi():
    text=format_mla_citation({'title':'Fixture','authors':'Alex Writer','year':2020,'doi':'10.1/fixture'})
    assert '2020' in text and 'https://doi.org/10.1/fixture' in text and 'Alex Writer' in text

@pytest.mark.parametrize('fetcher',[crossref_fetcher.search_works,openalex_fetcher.search_works,semantic_scholar_fetcher.search_works])
def test_bad_success_response_is_not_a_zero_hit_search(fetcher):
    with patch('fetchers.common.get_json',return_value={}):
        with pytest.raises(SourceError): fetcher('fixture')

def test_cloud_llm_default_url_never_sends_key_to_localhost():
    from littools.llm import call_llm
    with patch('littools.llm.get_config',return_value={'llm':{'backend':'deepseek','deepseek':{'model':'fixture-model','api_key':'test-placeholder'}}}), patch('littools.llm.requests.post') as request:
        request.return_value.json.return_value={'choices':[{'message':{'content':'Fixture answer'}}]}
        assert call_llm('Fixture prompt') == 'Fixture answer'
        assert request.call_args.args[0]=='https://api.deepseek.com/v1/chat/completions'
