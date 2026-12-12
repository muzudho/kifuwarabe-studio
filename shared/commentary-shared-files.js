export const maxInput = 1_000_000;

export function decodeGameRecord(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('shift_jis', { fatal: true }).decode(bytes); }
}

export function publicFileUrl(value, base, label) {
  let url;
  try { url = new URL(value, base); } catch { throw Error(`${label}のURLを確認してください。`); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw Error(`${label}には公開されているHTTPまたはHTTPSのURLを指定してください。`);
  }
  return url;
}

async function readPublicFile(url, label, signal) {
  let reader;
  try {
    const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
    if (!response.ok) throw Error();
    reader = response.body?.getReader();
    if (!reader) return new Uint8Array();
    const chunks = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxInput) {
        await reader.cancel();
        throw new RangeError();
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } catch (error) {
    if (error instanceof RangeError) throw Error(`${label}は1 MBまで読み込めます。`);
    throw Error(`${label}を読み込めませんでした。公開URLと、別サイトの場合は外部からの読み込み許可を確認してください。`);
  } finally {
    reader?.releaseLock();
  }
}

export async function loadSharedCommentary(pageUrl) {
  const params = pageUrl.searchParams;
  const kifu = params.get('kifu')?.trim();
  const commentary = params.get('commentary')?.trim();
  if (!kifu || !commentary) throw Error('棋譜（kifu）と解説（commentary）のURLを両方指定してください。');
  const recordUrl = publicFileUrl(kifu, pageUrl, '棋譜');
  const commentaryUrl = publicFileUrl(commentary, pageUrl, '解説');
  const signal = AbortSignal.timeout(12_000);
  const [recordBytes, commentaryBytes] = await Promise.all([
    readPublicFile(recordUrl, '棋譜', signal),
    readPublicFile(commentaryUrl, '解説', signal),
  ]);
  let record, notes;
  try { record = decodeGameRecord(recordBytes); }
  catch { throw Error('棋譜をUTF-8またはShift JISで読めませんでした。'); }
  try { notes = new TextDecoder('utf-8', { fatal: true }).decode(commentaryBytes); }
  catch { throw Error('解説MarkdownはUTF-8で保存してください。'); }
  return { record, notes };
}
