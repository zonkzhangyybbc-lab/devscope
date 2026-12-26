import type { Files } from "./analysis";
const modules = import.meta.glob("../example/{src,tests}/**/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
export const exampleFiles: Files = Object.fromEntries(
  Object.entries(modules).map(([path, content]) => [
    path.replace("../example/", ""),
    content,
  ]),
);
export const exampleBaseline: Files = {
  ...exampleFiles,
  "src/energy.ts": exampleFiles["src/energy.ts"].replace(
    "  if (mass < 0) throw new Error('Mass must be non-negative');\n",
    "",
  ),
};
