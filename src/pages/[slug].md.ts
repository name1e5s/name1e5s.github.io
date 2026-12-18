import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { rewriteMarkdownRelativeImages } from "../lib/markdown-assets";
import { isIndexablePage } from "../lib/pages";

export async function getStaticPaths() {
  const pages = (await getCollection("pages")).filter(isIndexablePage);

  return pages.map((page) => ({
    params: { slug: page.id },
    props: {
      title: page.data.title,
      body: page.body ?? "",
      filePath: page.filePath,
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
