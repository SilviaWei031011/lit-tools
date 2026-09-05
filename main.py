"""Compatibility entry: python main.py QUERY delegates to the maintained CLI."""
import sys
from littools.cli import main
if __name__ == "__main__":
    sys.argv.insert(1, "search")
    main()
