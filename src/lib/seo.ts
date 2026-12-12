import { useEffect } from 'react';
import type { StudyResource } from '../types';
import { CATEGORY_MAP, formatSemesterLabel } from '../types';

interface SeoParams {
  title: string;
  description: string;
  path?: string;
  resource?: StudyResource | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function usePageSeo({ title, description, path, resource }: SeoParams) {
  useEffect(() => {
    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);

    const canonicalUrl = `${window.location.origin}${path || window.location.pathname}`;
    upsertMeta('property', 'og:url', canonicalUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);

    const existingScript = document.getElementById('pandasync-resource-jsonld');
    if (existingScript) existingScript.remove();

    if (resource) {
      const script = document.createElement('script');
      script.id = 'pandasync-resource-jsonld';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: resource.title,
        description: resource.description || `${resource.subject} ${CATEGORY_MAP[resource.category]?.label || 'Study Resource'} for ${formatSemesterLabel(resource.semester)}`,
        educationalLevel: formatSemesterLabel(resource.semester),
        about: resource.subject,
        learningResourceType: CATEGORY_MAP[resource.category]?.label || resource.category,
        encodingFormat: 'application/pdf',
        isAccessibleForFree: true,
        url: canonicalUrl,
        publisher: {
          '@type': 'Organization',
          name: 'PandaSync',
        },
      });
      document.head.appendChild(script);
    }
  }, [title, description, path, resource]);
}
