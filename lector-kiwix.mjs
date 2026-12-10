import http from 'node:http';
import https from 'node:https';
export async function readArticle(url, redirects = 0) {
  const client = url.protocol === 'https:' ? https : http;
  const res = await new Promise((resolve, reject) => {
    client.get(url, { signal: AbortSignal.timeout(20000), headers: { 'Accept-Encoding': 'identity' } }, resolve)
      .on('error', reject);
  });
  if (res.statusCode !== 200) {
    res.resume();
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
      return readArticle(new URL(res.headers.location, url), redirects + 1);
    }
    return '';
  }
  res.setEncoding('utf8');
  let body = '';
  for await (const chunk of res) body += chunk;
  return body;
}

