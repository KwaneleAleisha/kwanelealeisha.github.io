export function mapProjectPayload(form, editing) {
  const payload = {
    title: form.title,
    summary: form.summary,
    description: form.description,
    purpose: form.purpose,
    significance: form.significance,
    category: form.category,
    technologies: [...form.technologies],
    githubUrl: form.githubUrl || null,
    liveDemoUrl: form.liveDemoUrl || null,
    featured: Boolean(form.featured),
    displayOrder: Number(form.displayOrder),
    videoLinks: (form.videoLinks || []).map((video) => ({ url: video.url, title: video.title || null })),
  };
  if (editing) payload.slug = form.slug;
  return payload;
}
