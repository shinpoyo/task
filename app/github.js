// GitHub API を使って state.json / CONTEXT.md を読み書きする（ブラウザ用）
import { merge, normalize, serialize, renderContextMd } from './core.js';

const API = 'https://api.github.com';

function b64ToUtf8(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export class GitHubStore {
  constructor({ owner, repo, branch, dir, token }) {
    this.owner = owner.trim();
    this.repo = repo.trim();
    this.branch = (branch || '').trim();
    this.dir = (dir || 'ai-sync').trim().replace(/^\/+|\/+$/g, '');
    this.token = token.trim();
    this.lastCommit = null;
  }

  get statePath() {
    return `${this.dir}/state.json`;
  }

  async api(path, opts = {}) {
    const res = await fetch(`${API}/repos/${this.owner}/${this.repo}${path}`, {
      ...opts,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    if (!res.ok) {
      let msg = '';
      try {
        msg = (await res.json()).message;
      } catch {}
      const err = new Error(`GitHub API ${res.status}: ${msg || res.statusText}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  async resolveBranch() {
    if (!this.branch) this.branch = (await this.api('')).default_branch;
    return this.branch;
  }

  async headCommit() {
    const branch = await this.resolveBranch();
    const ref = await this.api(`/git/ref/heads/${encodeURIComponent(branch)}`);
    return ref.object.sha;
  }

  /** 指定コミット時点の state.json を読む（無ければ null） */
  async readAt(commitSha) {
    try {
      const f = await this.api(`/contents/${this.statePath}?ref=${commitSha}`);
      return normalize(JSON.parse(b64ToUtf8(f.content)));
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  /** リモートの最新を取得 */
  async pull() {
    const head = await this.headCommit();
    const state = await this.readAt(head);
    this.lastCommit = head;
    return { state, commit: head };
  }

  /**
   * ローカルの状態をリモートとマージして 1コミットで書き込む。
   * 他のAIが同時に書いていたら（fast-forward できなかったら）取り直してマージし再試行。
   */
  async push(localState, message = 'AI Sync Hub: 更新') {
    for (let attempt = 0; attempt < 4; attempt++) {
      const head = await this.headCommit();
      const remote = await this.readAt(head);
      const merged = remote ? merge(remote, localState) : normalize(localState);
      const newJson = serialize(merged);
      if (remote && serialize(remote) === newJson) {
        this.lastCommit = head;
        return { state: merged, commit: head, changed: false };
      }
      const commit = await this.api(`/git/commits/${head}`);
      const tree = await this.api('/git/trees', {
        method: 'POST',
        body: JSON.stringify({
          base_tree: commit.tree.sha,
          tree: [
            { path: this.statePath, mode: '100644', type: 'blob', content: newJson },
            { path: `${this.dir}/CONTEXT.md`, mode: '100644', type: 'blob', content: renderContextMd(merged) },
          ],
        }),
      });
      const newCommit = await this.api('/git/commits', {
        method: 'POST',
        body: JSON.stringify({ message, tree: tree.sha, parents: [head] }),
      });
      try {
        await this.api(`/git/refs/heads/${encodeURIComponent(this.branch)}`, {
          method: 'PATCH',
          body: JSON.stringify({ sha: newCommit.sha, force: false }),
        });
        this.lastCommit = newCommit.sha;
        return { state: merged, commit: newCommit.sha, changed: true };
      } catch (e) {
        if (e.status !== 422 && e.status !== 409) throw e;
        // 先に誰かが書き込んだ → やり直し
      }
    }
    throw new Error('他の更新と競合が続いたため保存できませんでした。もう一度お試しください。');
  }
}
