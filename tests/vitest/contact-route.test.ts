import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/contact/route";

const { checkBotId, createTransport, sendMail } = vi.hoisted(() => ({
  checkBotId: vi.fn(),
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock("botid/server", () => ({ checkBotId }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

const origin = "https://boot-da.vercel.app";
const email = "boot.da.good.job@gmail.com";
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
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "fake app password");
    checkBotId.mockResolvedValue({ isHuman: true, isBot: false });
    createTransport.mockReturnValue({ sendMail });
    sendMail.mockResolvedValue({ accepted: [email] });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("sends to the fixed operations inbox and uses the visitor email only for replies", async () => {
    const response = await submit({ ...inquiry, to: "untrusted@example.com" });
    expect(await response.json()).toEqual({ sent: true });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: email, pass: "fakeapppassword" },
      }),
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: { name: "붙다 문의", address: email },
      to: email,
      replyTo: inquiry.replyTo,
      subject: "[붙다 문의] 동기화",
      text: inquiry.message,
    });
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
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("reports delivery errors without returning credentials or provider details", async () => {
    sendMail.mockRejectedValue(new Error("private SMTP error"));
    const response = await submit();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("private SMTP error");
    vi.stubEnv("CONTACT_GMAIL_APP_PASSWORD", "");
    expect((await submit()).status).toBe(503);
  });
});
