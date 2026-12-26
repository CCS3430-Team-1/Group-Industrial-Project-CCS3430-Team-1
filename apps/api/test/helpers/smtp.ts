import { createServer, type Server } from "node:net";

export interface ReceivedEmail {
  /** The MAIL FROM and RCPT TO lines. */
  envelope: string[];
  /** Headers and body as sent. */
  data: string;
}

/** Just enough of an SMTP server to accept messages and keep their text. */
export function startFakeSmtp(port = 0): Promise<{ server: Server; port: number; messages: ReceivedEmail[] }> {
  const messages: ReceivedEmail[] = [];

  const server = createServer((socket) => {
    let envelope: string[] = [];
    let buffer = "";
    let inData = false;
    socket.write("220 fake ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          messages.push({ envelope, data: buffer.slice(0, end) });
          envelope = [];
          buffer = buffer.slice(end + 5);
          inData = false;
          socket.write("250 queued\r\n");
          continue;
        }
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250 fake\r\n");
        else if (command === "MAIL" || command === "RCPT") {
          envelope.push(line);
          socket.write("250 ok\r\n");
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (command === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 ok\r\n");
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: typeof address === "object" && address ? address.port : 0, messages });
    });
  });
}
