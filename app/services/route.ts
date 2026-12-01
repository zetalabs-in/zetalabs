/**
 * The old /services page belonged to the previous site. 410 Gone (rather than 404) tells Google the
 * page was removed on purpose, so it drops it from the index faster.
 */
const gone = () =>
  new Response("Gone", { status: 410, headers: { "Content-Type": "text/plain", "X-Robots-Tag": "noindex" } });

export const GET = gone;
export const HEAD = gone;
