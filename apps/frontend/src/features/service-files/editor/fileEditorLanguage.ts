export const getLanguage = (fileName: string): string => {
  const name = fileName.toLowerCase();
  const extension = name.split(".").pop();

  if (name.startsWith(".env")) return "ini";
  if (name === "dockerfile") return "dockerfile";

  switch (extension) {
    case "json":
      return "json";
    case "yml":
    case "yaml":
      return "yaml";
    case "js":
    case "jsx":
      return "javascript";
    case "ts":
    case "tsx":
      return "typescript";
    case "properties":
    case "cfg":
    case "conf":
    case "config":
    case "ini":
    case "toml":
      return "ini";
    case "xml":
      return "xml";
    case "html":
      return "html";
    case "css":
      return "css";
    case "scss":
      return "scss";
    case "sh":
      return "shell";
    case "md":
      return "markdown";
    case "py":
      return "python";
    case "java":
      return "java";
    case "php":
      return "php";
    case "sql":
      return "sql";
    default:
      return "plaintext";
  }
};

export const getLanguageLabel = (language: string): string => {
  const labels: Record<string, string> = {
    plaintext: "Plain Text",
    json: "JSON",
    yaml: "YAML",
    javascript: "JavaScript",
    typescript: "TypeScript",
    ini: "INI / Configuration",
    dockerfile: "Dockerfile",
    xml: "XML",
    html: "HTML",
    css: "CSS",
    scss: "SCSS",
    shell: "Shell",
    markdown: "Markdown",
    python: "Python",
    java: "Java",
    php: "PHP",
    sql: "SQL",
  };

  return labels[language] ?? language;
};
