export function GET() {
  return Response.json(
    { status: 'ok', service: 'littools', version: '0.3.0' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
