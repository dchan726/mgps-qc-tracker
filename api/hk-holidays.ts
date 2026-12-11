const HK_1823_ICAL_JSON_URL = 'https://www.1823.gov.hk/common/ical/tc.json';

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch(HK_1823_ICAL_JSON_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MGPS-QC-Tracker/1.0',
      },
    });

    if (!upstream.ok) {
      return Response.json(
        { error: `1823.gov.hk responded with status ${upstream.status}` },
        { status: 502 },
      );
    }

    const rawText = (await upstream.text()).replace(/^\uFEFF/, '');
    const parsed: unknown = JSON.parse(rawText);

    return Response.json(parsed, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return Response.json({ error: message }, { status: 502 });
  }
}
