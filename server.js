const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 4174);
const types = {
  ".html":"text/html; charset=utf-8",
  ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8"
};

async function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", chunk => body += chunk);
    request.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); }
      catch { reject(new Error("Invalid JSON")); }
    });
    request.on("error", reject);
  });
}

http.createServer((request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host}`).pathname;
  if (pathname === "/api/chat" && request.method === "POST") {
    readJson(request).then(async payload => {
      const provider = payload.provider || "openai";
      const apiKey = provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
      if (!apiKey) {
        response.writeHead(503, {"Content-Type":"application/json"});
        response.end(JSON.stringify({
          error:"Live AI unavailable",
          message:provider === "gemini"
            ? "Set GEMINI_API_KEY on the server."
            : "Set OPENAI_API_KEY on the server."
        }));
        return;
      }
      const model = payload.model || (provider === "gemini"
        ? process.env.GEMINI_MODEL || "gemini-2.5-flash"
        : process.env.OPENAI_MODEL || "gpt-4.1-mini");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        let lastError;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            let upstream;
            let reply;
            if (provider === "gemini") {
              upstream = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
                {
                  method:"POST",
                  headers:{
                    "x-goog-api-key":apiKey,
                    "Content-Type":"application/json"
                  },
                  body:JSON.stringify({
                    contents:(payload.messages || []).map(message => ({
                      role:message.role === "assistant" ? "model" : "user",
                      parts:[{text:message.content}]
                    }))
                  }),
                  signal:controller.signal
                }
              );
              const data = await upstream.json();
              if (!upstream.ok) throw new Error(data.error?.message || `Provider returned ${upstream.status}`);
              reply = data.candidates?.[0]?.content?.parts?.map(part => part.text).filter(Boolean).join("\n")
                || "No response was returned.";
              response.writeHead(200, {"Content-Type":"application/json"});
              response.end(JSON.stringify({reply, model, provider}));
              return;
            }
            upstream = await fetch("https://api.openai.com/v1/responses", {
              method:"POST",
              headers:{
                "Authorization":`Bearer ${apiKey}`,
                "Content-Type":"application/json"
              },
              body:JSON.stringify({
                model,
                input: (payload.messages || []).map(message => ({
                  role: message.role === "assistant" ? "assistant" : "user",
                  content: [{type:"input_text", text:message.content}]
                }))
              }),
              signal:controller.signal
            });
            const data = await upstream.json();
            if (!upstream.ok) throw new Error(data.error?.message || `Provider returned ${upstream.status}`);
            reply = data.output_text || data.output?.map(item => item.content?.map(part => part.text).join("") ).filter(Boolean).join("\n") || "No response was returned.";
            response.writeHead(200, {"Content-Type":"application/json"});
            response.end(JSON.stringify({reply, model}));
            return;
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError;
      } catch (error) {
        response.writeHead(502, {"Content-Type":"application/json"});
        response.end(JSON.stringify({error:"AI request failed",message:error.name === "AbortError" ? "The AI request timed out." : "Could not reach the configured AI provider."}));
      } finally {
        clearTimeout(timeout);
      }
    }).catch(error => {
      response.writeHead(400, {"Content-Type":"application/json"});
      response.end(JSON.stringify({error:error.message}));
    });
    return;
  }
  const requested = pathname === "/" ? "/index.html" : pathname;
  const file = path.resolve(root, `.${requested}`);
  if (!file.startsWith(root)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, {"Content-Type": types[path.extname(file)] || "application/octet-stream"});
    response.end(data);
  });
}).listen(port, "127.0.0.1", () => {
  console.log(`NEXUS OS preview: http://127.0.0.1:${port}`);
});
