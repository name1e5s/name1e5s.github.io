import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { buildSlugIndex, sortPosts } from "../../lib/blog";
import { rewriteMarkdownRelativeImages } from "../../lib/markdown-assets";

export async function getStaticPaths() {
  const posts = sortPosts(await getCollection("blog"));
  const slugIndex = buildSlugIndex(posts);

  return Array.from(slugIndex.entries()).map(([slug, post]) => ({
    params: { slug },
    props: {
      title: post.data.title,
      body: post.body ?? "",
      filePath: post.filePath,
    },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const title = props.title as string;
  const rawBody = (props.body as string).trim();
  const filePath = props.filePath as string | undefined;
  const body = await rewriteMarkdownRelativeImages(rawBody, filePath);
  const markdown = `# ${title}\n\n${body}\n`;

  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
};
