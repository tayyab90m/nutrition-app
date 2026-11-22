// Local browser tests intercept the final delivery call and read the code from disk.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const mailbox = process.env.NUTRIFREE_TEST_MAILBOX;
if (process.env.NODE_ENV !== "test" || !mailbox) {
  throw new Error("The recovery mailbox requires a test environment and a mailbox directory.");
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (input !== "https://api.resend.com/emails") return realFetch(input, init);
  const { to, text } = JSON.parse(init.body);
  if (!/^sync-[a-f0-9-]+@nutrifree\.test$/.test(to)) {
    throw new Error("Unexpected recovery test recipient");
  }
  await writeFile(join(mailbox, to), text, { mode: 0o600 });
  return Response.json({ id: "local-test-delivery" });
};
