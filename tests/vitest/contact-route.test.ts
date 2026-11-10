import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/contact/route";

const { checkBotId, createTransport, sendMail } = vi.hoisted(() => ({
  checkBotId: vi.fn(),
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock("botid/server", () => ({ checkBotId }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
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
    vi.stubEnv("CONTACT_EMAIL_PROVIDER", undefined);
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", undefined);
    vi.stubEnv("CONTACT_FORMSPREE_FORM_ID", "testform");
    vi.stubGlobal("fetch", formspreeFetch);
    checkBotId.mockResolvedValue({ isHuman: true, isBot: false });
    formspreeFetch.mockResolvedValue(Response.json({ ok: true }));
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({ accepted: ["boot.da.good.job@gmail.com"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends only validated fields to the configured form", async () => {
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    const response = await submit({ ...inquiry, to: "untrusted@example.com" });
    expect(createTransport).not.toHaveBeenCalled();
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

  it("uses Gmail only when selected and sends to the fixed operations address", async () => {
    vi.stubEnv("CONTACT_EMAIL_PROVIDER", "gmail");
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    vi.stubEnv("CONTACT_FORMSPREE_FORM_ID", undefined);

    const response = await submit({ ...inquiry, to: "untrusted@example.com" });
    expect(await response.json()).toEqual({ sent: true });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: "boot.da.good.job@gmail.com", pass: "abcdefghijklmnop" },
      }),
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: { name: "붙다 문의", address: "boot.da.good.job@gmail.com" },
      to: "boot.da.good.job@gmail.com",
      replyTo: inquiry.replyTo,
      subject: "[붙다 문의] 동기화",
      text: inquiry.message,
    });
    expect(formspreeFetch).not.toHaveBeenCalled();
  });

  it("blocks bots and missing Gmail credentials without contacting a provider", async () => {
    vi.stubEnv("CONTACT_EMAIL_PROVIDER", "gmail");
    expect((await submit()).status).toBe(503);

    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    checkBotId.mockResolvedValue({ isHuman: false, isBot: true });
    expect((await submit()).status).toBe(403);
    expect(createTransport).not.toHaveBeenCalled();
    expect(formspreeFetch).not.toHaveBeenCalled();
  });

  it("reports SMTP failures without falling back or leaking provider details", async () => {
    vi.stubEnv("CONTACT_EMAIL_PROVIDER", "gmail");
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    sendMail
      .mockRejectedValueOnce(new Error("private SMTP error"))
      .mockResolvedValueOnce({ accepted: [] });

    const response = await submit();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("private SMTP error");
    expect((await submit()).status).toBe(502);
    expect(formspreeFetch).not.toHaveBeenCalled();
  });
});
