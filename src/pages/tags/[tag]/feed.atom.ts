import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE } from "../../../config";
import { getTagMap, sortPosts, sortPostsByDate, type PostEntry } from "../../../lib/blog";
import { buildAtomFeed } from "../../../lib/feed";

export async function getStaticPaths() {
  const posts = sortPosts(await getCollection("blog"));
  const tags = getTagMap(posts);

  return Array.from(tags.entries()).map(([tag, tagPosts]) => ({
    params: { tag },
    props: {
      tagName: tag,
      posts: sortPostsByDate(tagPosts).slice(0, 10),
    },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const tagName = props.tagName as string;
  const tagPosts = props.posts as PostEntry[];

  const xml = buildAtomFeed({
    posts: tagPosts,
    feedPath: `/tags/${encodeURIComponent(tagName)}/feed.atom`,
    title: `${SITE.title} - ${tagName}`,
    subtitle: `Recent blog posts tagged with '${tagName}'`,
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/atom+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
};
