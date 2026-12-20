export function validFormPost(req) {
  const mediaType = req.headers["content-type"]
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (
    mediaType &&
    mediaType !== "application/x-www-form-urlencoded" &&
    mediaType !== "multipart/form-data"
  )
    return false;
  if (
    mediaType === "multipart/form-data" &&
    !/\bboundary=(?:"[^"\r\n]{1,70}"|[A-Za-z0-9'()+_,.\/-]{1,70})/i.test(
      req.headers["content-type"],
    )
  )
    return false;
  if (!mediaType && req.headers["sec-fetch-site"] !== "same-origin")
    return false;
  return req.headers["sec-fetch-site"] !== "cross-site";
}

export async function readFormPost(req, maxBytes = 9 * 1024 * 1024) {
  const type = req.headers["content-type"] || "",
    mediaType = type.split(";", 1)[0].trim().toLowerCase(),
    chunks = [];
  let length = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += bytes.length;
    if (length > maxBytes) throw Object.assign(Error("Eingabe zu lang."), { status: 413 });
    chunks.push(bytes);
  }
  const body = Buffer.concat(chunks, length);
  if (mediaType !== "multipart/form-data")
    return new URLSearchParams(body.toString("utf8"));
  const boundary = type.match(/\bboundary=(?:"([^"\r\n]{1,70})"|([^;\s]{1,70}))/i),
    delimiter = Buffer.from("--" + (boundary?.[1] || boundary?.[2] || ""));
  if (delimiter.length < 3) throw Error("Ungültiger Datei-Upload.");
  const form = new URLSearchParams(),
    uploads = new Map();
  let cursor = 0;
  while (true) {
    const start = body.indexOf(delimiter, cursor);
    if (start < 0) break;
    if (body[start + delimiter.length] === 45) break;
    let partStart = start + delimiter.length;
    if (body.subarray(partStart, partStart + 2).equals(Buffer.from("\r\n")))
      partStart += 2;
    const headersEnd = body.indexOf(Buffer.from("\r\n\r\n"), partStart);
    if (headersEnd < 0) throw Error("Ungültiger Datei-Upload.");
    const next = body.indexOf(delimiter, headersEnd + 4);
    if (next < 0) throw Error("Ungültiger Datei-Upload.");
    const headers = body.subarray(partStart, headersEnd).toString("latin1"),
      disposition = headers.match(/content-disposition:\s*form-data;([^\r\n]+)/i)?.[1] || "",
      name = disposition.match(/\bname="([^"\r\n]*)"/i)?.[1];
    let dataEnd = next;
    if (body.subarray(dataEnd - 2, dataEnd).equals(Buffer.from("\r\n")))
      dataEnd -= 2;
    const content = body.subarray(headersEnd + 4, dataEnd),
      filename = disposition.match(/\bfilename="([^"\r\n]*)"/i)?.[1];
    if (name && filename !== undefined) {
      if (filename && content.length) {
        if (uploads.size >= 2) throw Error("Bitte höchstens zwei Bannerdateien hochladen.");
        uploads.set(name, {
          name: filename.replaceAll("\\", "/").split("/").at(-1).slice(0, 100),
          type: headers.match(/\bcontent-type:\s*([^\r\n;]+)/i)?.[1]?.trim().toLowerCase() || "",
          data: Buffer.from(content),
        });
      }
    } else if (name) form.append(name, content.toString("utf8"));
    cursor = next;
  }
  Object.defineProperty(form, "uploads", { value: uploads });
  return form;
}
