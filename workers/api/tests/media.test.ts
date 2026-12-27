import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { fetchWorker } from './helpers/worker';

async function reset(): Promise<void> {
  const media = env.MEDIA;
  if (!media) throw new Error('Media test binding is unavailable.');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM media_assets'),
    env.DB.prepare('DELETE FROM projects'),
  ]);
  await media.delete('media/range-video.mp4');
}

async function seedPublishedMedia(): Promise<void> {
  const media = env.MEDIA;
  if (!media) throw new Error('Media test binding is unavailable.');
  const timestamp = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO projects
      (id, title, slug, summary, description, purpose, significance, category, technologies_json,
       github_url, live_demo_url, status, featured, display_order, created_at, updated_at,
       published_at, deleted_at, deleted_by, archived_at, archived_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind('range-project', 'Range Project', 'range-project', 'Summary', 'Description', 'Purpose', 'Significance', 'Web', '["Video"]', null, null, 'published', 0, 0, timestamp, timestamp, timestamp, null, null, null, null),
    env.DB.prepare(`INSERT INTO media_assets
      (id, object_key, original_filename, mime_type, media_type, size_bytes, project_id, alt_text, display_order, is_thumbnail, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind('range-media', 'media/range-video.mp4', 'range-video.mp4', 'video/mp4', 'video', 10, 'range-project', '', 0, 0, timestamp),
  ]);
  await media.put('media/range-video.mp4', new TextEncoder().encode('0123456789'), { httpMetadata: { contentType: 'video/mp4' } });
}

beforeEach(async () => {
  await reset();
  await seedPublishedMedia();
});

describe('public media delivery', () => {
  it('supports full responses, byte ranges, HEAD, and invalid range rejection', async () => {
    const full = await fetchWorker('https://api.example.test/api/v1/media/range-media');
    expect(full.status).toBe(200);
    expect(full.headers.get('Content-Length')).toBe('10');
    expect(new TextDecoder().decode(await full.arrayBuffer())).toBe('0123456789');

    const partial = await fetchWorker(new Request('https://api.example.test/api/v1/media/range-media', { headers: { Range: 'bytes=2-5' } }));
    expect(partial.status).toBe(206);
    expect(partial.headers.get('Content-Range')).toBe('bytes 2-5/10');
    expect(partial.headers.get('Accept-Ranges')).toBe('bytes');
    expect(partial.headers.get('Content-Length')).toBe('4');
    expect(new TextDecoder().decode(await partial.arrayBuffer())).toBe('2345');

    const head = await fetchWorker(new Request('https://api.example.test/api/v1/media/range-media', { method: 'HEAD' }));
    expect(head.status).toBe(200);
    expect(head.body).toBeNull();
    expect(head.headers.get('Content-Length')).toBe('10');

    const invalid = await fetchWorker(new Request('https://api.example.test/api/v1/media/range-media', { headers: { Range: 'bytes=50-60' } }));
    expect(invalid.status).toBe(416);
    expect(invalid.headers.get('Content-Range')).toBe('bytes */10');
  });

  it('does not deliver media associated with draft projects', async () => {
    await env.DB.prepare("UPDATE projects SET status = 'draft', published_at = NULL WHERE id = ?").bind('range-project').run();
    const response = await fetchWorker('https://api.example.test/api/v1/media/range-media');
    expect(response.status).toBe(404);
  });
});
