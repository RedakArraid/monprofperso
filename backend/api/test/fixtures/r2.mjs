// In-memory S3 protocol fixture for CI. Only synthetic test files enter it.
import { createServer } from "node:http";
import { createHash } from "node:crypto";

const objects = new Map();
const xmlError = (res, status, code) => res.writeHead(status, { "Content-Type": "application/xml" }).end(
  `<Error><Code>${code}</Code><Message>fixture</Message></Error>`,
);

createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const key = decodeURIComponent(url.pathname);
  if (url.searchParams.get("list-type") === "2") {
    const any = [...objects.keys()].some(k => k.startsWith(key.replace(/\/$/, "") + "/"));
    res.setHeader("Content-Type", "application/xml");
    res.end(`<ListBucketResult><IsTruncated>false</IsTruncated>${any ? "<Contents><Key>fixture</Key></Contents>" : ""}</ListBucketResult>`);
    return;
  }
  if (req.method === "PUT") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const etag = `"${createHash("md5").update(body).digest("hex")}"`;
    objects.set(key, { body, etag, type: req.headers["content-type"] });
    res.writeHead(200, { ETag: etag }).end();
  } else if (req.method === "DELETE") {
    if (key.endsWith("/local-regression/unavailable.pdf")) { xmlError(res, 503, "ServiceUnavailable"); return; }
    objects.delete(key);
    res.writeHead(204).end();
  } else {
    const object = objects.get(key);
    if (!object) { xmlError(res, 404, "NoSuchKey"); return; }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const from = range ? Number(range[1]) : 0;
    const to = range?.[2] ? Math.min(Number(range[2]), object.body.length - 1) : object.body.length - 1;
    if (range && (from > to || from >= object.body.length)) { xmlError(res, 416, "InvalidRange"); return; }
    const body = object.body.subarray(from, to + 1);
    res.writeHead(range ? 206 : 200, {
      "Content-Type": object.type || "application/octet-stream", "Content-Length": body.length, ETag: object.etag,
      ...(range ? { "Content-Range": `bytes ${from}-${to}/${object.body.length}` } : {}),
    }).end(req.method === "HEAD" ? undefined : body);
  }
}).listen(Number(process.env.R2_TEST_PORT || 18293), "127.0.0.1");
