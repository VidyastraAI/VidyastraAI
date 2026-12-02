const AppError = require('./AppError');
const { randomBytes } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const tokenFile = path.resolve(__dirname, '../../../AI_Architecture/.service-token');

function workerConnection() {
  const origin = new URL(process.env.PYTHON_SERVER_URL || 'http://127.0.0.1:8000');
  if (origin.hostname === 'localhost') origin.hostname = '127.0.0.1';
  let secret = process.env.AI_SERVICE_TOKEN;
  if (!secret && ['127.0.0.1', '[::1]'].includes(origin.hostname)) {
    try {
      secret = readFileSync(tokenFile, 'utf8').trim();
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    if (!secret) {
      try {
        writeFileSync(tokenFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
      secret = readFileSync(tokenFile, 'utf8').trim();
    }
  }
  return { origin, secret };
}

async function request(endpoint, body, timeout = 210_000) {
  const { origin, secret } = workerConnection();
  if (!secret) throw new AppError('Configure the same AI_SERVICE_TOKEN on the API and worker.', 503);

  let response;
  try {
    response = await fetch(new URL(`/api/ai/${endpoint}`, origin), {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(secret ? { 'X-AI-Service-Token': secret } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout)
    });
  } catch (err) {
    const message = err.name === 'TimeoutError'
      ? 'AI generation took too long. Try a shorter request.'
      : 'The AI worker is offline. Start VidyAstra with run_project.bat.';
    throw new AppError(message, 503);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    if (response.status === 401) {
      throw new AppError('The AI worker authentication does not match the API. Restart both project services.', 503);
    }
    if (response.status === 503 && typeof result?.detail === 'string') {
      throw new AppError(result.detail, 503);
    }
    throw new AppError(response.status === 404 ? 'AI resource not found.' : 'The AI worker could not complete the request.',
      response.status === 404 ? 404 : 502);
  }
  return result;
}

module.exports = {
  request,
  askQuestion: (question, collectionName, history) => request('ask', { question, collection_name: collectionName, history }),
  processVideo: (filename, jobId) => request('process', { filename, job_id: jobId }, 15_000),
  getJobStatus: (jobId) => request(`status/${encodeURIComponent(jobId)}`, undefined, 10_000),
  retryQuiz: (jobId, retryId) => request(`quiz-retry/${encodeURIComponent(jobId)}/${encodeURIComponent(retryId)}`, {}, 10_000),
  getMaterials: (jobId) => request(`materials/${encodeURIComponent(jobId)}`)
};
