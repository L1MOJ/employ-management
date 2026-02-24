import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";

const files = ["index.html", "styles.css", "app.js", "supabase-schema.sql", "README.md"];
const distDir = "dist";

mkdirSync(distDir, { recursive: true });
for (const file of files) {
  copyFileSync(file, `${distDir}/${file}`);
}

const escapeJs = (value = "") => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const supabaseUrl = process.env.SUPABASE_URL || "";
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "";

const configContent = `window.APP_CONFIG = {\n  supabaseUrl: "${escapeJs(supabaseUrl)}",\n  supabaseAnonKey: "${escapeJs(supabaseAnonKey)}"\n};\n`;

writeFileSync(`${distDir}/config.js`, configContent, "utf8");
