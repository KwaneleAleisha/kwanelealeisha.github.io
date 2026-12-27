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
  };
  if (editing) payload.slug = form.slug;
  return payload;
}
