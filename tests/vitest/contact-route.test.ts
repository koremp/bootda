import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/contact/route";

const { checkBotId } = vi.hoisted(() => ({ checkBotId: vi.fn() }));
vi.mock("botid/server", () => ({ checkBotId }));
const formspreeFetch = vi.fn();

const origin = "https://boot-da.vercel.app";
const inquiry = {
  subject: "동기화",
  message: "문의 내용",
  replyTo: "user@example.com",
};

function submit(body: unknown = inquiry, requestOrigin = origin) {
  return POST(
    new Request(origin + "/api/contact", {
      method: "POST",
      headers: {
        origin: requestOrigin,
        "Content-Type": "application/json",
        "x-boot-da": "1",
      },
      body: JSON.stringify(body),
    }),
  );
}

describe("contact mail delivery", () => {
  beforeEach(() => {
    vi.stubEnv("CONTACT_FORMSPREE_FORM_ID", "testform");
    vi.stubGlobal("fetch", formspreeFetch);
    checkBotId.mockResolvedValue({ isHuman: true, isBot: false });
    formspreeFetch.mockResolvedValue(Response.json({ ok: true }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends only validated fields to the configured form", async () => {
    const response = await submit({ ...inquiry, to: "untrusted@example.com" });
    expect(await response.json()).toEqual({ sent: true });
    expect(formspreeFetch).toHaveBeenCalledWith(
      "https://formspree.io/f/testform",
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        headers: expect.objectContaining({ Referer: origin + "/contact" }),
        body: JSON.stringify({
          subject: "[붙다 문의] 동기화",
          message: inquiry.message,
          email: inquiry.replyTo,
        }),
      }),
    );
  });

  it("rejects bot traffic, cross-origin traffic and malformed reply addresses before sending", async () => {
    checkBotId.mockResolvedValue({ isHuman: false, isBot: true });
    expect((await submit()).status).toBe(403);
    expect((await submit(inquiry, "https://other.example.com")).status).toBe(
      403,
    );
    expect(
      (await submit({ ...inquiry, replyTo: "a@b.com,c@d.com" })).status,
    ).toBe(400);
    checkBotId.mockResolvedValue({ isHuman: true });
    expect((await submit()).status).toBe(403);
    expect(formspreeFetch).not.toHaveBeenCalled();
  });

  it("reports delivery errors without returning credentials or provider details", async () => {
    formspreeFetch.mockRejectedValue(new Error("private provider error"));
    const response = await submit();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("private provider error");
    vi.stubEnv("CONTACT_FORMSPREE_FORM_ID", "https://other.example.com/");
    expect((await submit()).status).toBe(503);
  });
  it("reports throttling and allows an inquiry without a reply address", async () => {
    formspreeFetch.mockResolvedValue(new Response(null, { status: 429 }));
    expect((await submit({ ...inquiry, replyTo: "" })).status).toBe(429);
    expect(formspreeFetch).toHaveBeenCalledWith(
      "https://formspree.io/f/testform",
      expect.objectContaining({
        body: JSON.stringify({
          subject: "[붙다 문의] 동기화",
          message: inquiry.message,
        }),
      }),
    );
  });
});
