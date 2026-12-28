import assert from "node:assert/strict";
import test from "node:test";
import { parseResponse } from "../src/admin/api/client.js";
import { normalizeApiBaseUrl, resolveApiConfiguration } from "../src/admin/api/config.js";
import { mapProjectPayload } from "../src/admin/api/project-payload.js";

const form = {
  title: "Project", summary: "Summary", description: "Description", purpose: "Purpose", significance: "Significance", category: "Web",
  technologies: ["React", "Cloudflare"], githubUrl: "", liveDemoUrl: "https://example.test", featured: true, displayOrder: "4",
  slug: "project", status: "published", deletedAt: null, images: [{ id: "image" }], videos: [{ id: "video" }], videoLinks: [{ url: "https://youtu.be/demo", title: "Demo" }],
};

test("create payload maps only backend-supported create fields", () => {
  assert.deepEqual(mapProjectPayload(form, false), {
    title: "Project", summary: "Summary", description: "Description", purpose: "Purpose", significance: "Significance", category: "Web",
    technologies: ["React", "Cloudflare"], githubUrl: null, liveDemoUrl: "https://example.test", featured: true, displayOrder: 4, videoLinks: [{ url: "https://youtu.be/demo", title: "Demo" }],
  });
});

test("edit payload includes slug but excludes read-only project state", () => {
  const payload = mapProjectPayload(form, true);
  assert.equal(payload.slug, "project");
  assert.equal("status" in payload, false);
  assert.equal("deletedAt" in payload, false);
  assert.equal("images" in payload, false);
  assert.equal("videos" in payload, false);
  assert.deepEqual(payload.technologies, ["React", "Cloudflare"]);
});

test("API errors preserve backend status, code and validation details", async () => {
  const response = new Response(JSON.stringify({ success: false, error: { code: "BAD_REQUEST", message: "Invalid project field.", details: [{ field: "title", message: "Required." }] } }), { status: 400 });
  await assert.rejects(parseResponse(response), (error) => {
    assert.equal(error.status, 400);
    assert.equal(error.code, "BAD_REQUEST");
    assert.deepEqual(error.details, [{ field: "title", message: "Required." }]);
    return true;
  });
});

test("API configuration normalizes an origin and preserves an explicit API path", () => {
  assert.equal(normalizeApiBaseUrl("https://api.example.test", "production"), "https://api.example.test/api/v1");
  assert.equal(normalizeApiBaseUrl("https://api.example.test/api/v1/", "production"), "https://api.example.test/api/v1");
});

test("production API configuration fails closed when missing", () => {
  assert.throws(() => normalizeApiBaseUrl(undefined, "production"), /must be configured/);
  assert.deepEqual(resolveApiConfiguration(undefined, "production"), {
    apiBaseUrl: "",
    error: "VITE_API_BASE_URL must be configured for production builds.",
  });
});

test("development API configuration has an explicit local-only default", () => {
  assert.equal(normalizeApiBaseUrl(undefined, "development"), "http://localhost:8787/api/v1");
});
