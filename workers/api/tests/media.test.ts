import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { fetchWorker } from './helpers/worker';
import { associateMedia } from '../src/repositories/media.repository';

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

  it('keeps one thumbnail when a new project image becomes primary', async () => {
    await env.DB.prepare(`INSERT INTO project_images (id, project_id, object_key, alt_text, mime_type, size_bytes, display_order, is_thumbnail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind('legacy-thumb', 'range-project', 'legacy/thumb.webp', '', 'image/webp', 3, 0, 1, new Date().toISOString()).run();
    await env.DB.prepare(`INSERT INTO media_assets (id, object_key, original_filename, mime_type, media_type, size_bytes, project_id, alt_text, display_order, is_thumbnail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind('new-thumb', 'media/new-thumb.webp', 'new-thumb.webp', 'image/webp', 'image', 3, 'range-project', '', 1, 0, new Date().toISOString()).run();
    expect(await associateMedia(env.DB, 'new-thumb', 'range-project', 'New thumbnail', 0, true)).toBe(true);
    const legacy = await env.DB.prepare('SELECT is_thumbnail FROM project_images WHERE id = ?').bind('legacy-thumb').first<{ is_thumbnail: number }>();
    const current = await env.DB.prepare('SELECT is_thumbnail FROM media_assets WHERE id = ?').bind('new-thumb').first<{ is_thumbnail: number }>();
    expect(legacy?.is_thumbnail).toBe(0);
    expect(current?.is_thumbnail).toBe(1);
  });
});
