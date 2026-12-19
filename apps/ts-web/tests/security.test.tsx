import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { applyProfileUpdate, type UserProfile } from "../src/security/schemas";

const INITIAL_PROFILE: UserProfile = {
  displayName: "Alice",
  bio: "Security learner",
  websiteUrl: "https://example.com",
  role: "user",
};

describe("ts-web security controls", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects javascript: URLs and preserves the existing safe link", async () => {
    render(<App />);

    const urlInput = screen.getByLabelText("Website URL");
    fireEvent.change(urlInput, { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "更新" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/https?|URL/i);

    const link = screen.getByRole("link", { name: "https://example.com" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("auto-escapes HTML/script payloads in Bio with zero img elements", async () => {
    render(<App />);

    const payload = '<img src="x" onerror="alert(1)" />';
    fireEvent.change(screen.getByLabelText("Bio"), {
      target: { value: payload },
    });
    fireEvent.click(screen.getByRole("button", { name: "更新" }));

    expect(
      await screen.findByText(payload, { selector: "p" }),
    ).toBeInTheDocument();
    expect(document.querySelectorAll("img").length).toBe(0);
  });

  it("renders external links with rel=noopener noreferrer and omits link when empty", async () => {
    render(<App />);

    const initialLink = screen.getByRole("link", {
      name: "https://example.com",
    });
    expect(initialLink).toHaveAttribute("target", "_blank");
    expect(initialLink).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.change(screen.getByLabelText("Website URL"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "更新" }));

    await waitFor(() => {
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });
  });

  it("enforces displayName, bio, and websiteUrl boundary constraints", () => {
    expect(
      applyProfileUpdate(INITIAL_PROFILE, {
        displayName: "",
        bio: "",
        websiteUrl: "",
      }).ok,
    ).toBe(false);

    expect(
      applyProfileUpdate(INITIAL_PROFILE, {
        displayName: "a".repeat(41),
        bio: "",
        websiteUrl: "",
      }).ok,
    ).toBe(false);

    expect(
      applyProfileUpdate(INITIAL_PROFILE, {
        displayName: "Alice<script>",
        bio: "",
        websiteUrl: "",
      }).ok,
    ).toBe(false);

    expect(
      applyProfileUpdate(INITIAL_PROFILE, {
        displayName: "Alice",
        bio: "b".repeat(201),
        websiteUrl: "",
      }).ok,
    ).toBe(false);

    expect(
      applyProfileUpdate(INITIAL_PROFILE, {
        displayName: "Alice",
        bio: "",
        websiteUrl: `https://example.com/${"x".repeat(2040)}`,
      }).ok,
    ).toBe(false);
  });

  it("validates maximum-length and adversarial inputs within 50 ms (ReDoS-safe)", () => {
    const start = performance.now();
    const result = applyProfileUpdate(INITIAL_PROFILE, {
      displayName: `${"a".repeat(39)}!`,
      bio: "b".repeat(200),
      websiteUrl: `https://example.com/${"p".repeat(1900)}`,
    });
    const elapsedMs = performance.now() - start;

    expect(result.ok).toBe(false);
    expect(elapsedMs).toBeLessThan(50);
  });

  it("rejects mass assignment payloads attempting to overwrite role", () => {
    const result = applyProfileUpdate(INITIAL_PROFILE, {
      displayName: "Alice",
      bio: "Updated",
      websiteUrl: "https://example.com",
      role: "admin",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it("rejects prototype pollution keys without mutating Object.prototype", () => {
    const payload: unknown = JSON.parse(
      '{"displayName":"Alice","bio":"x","websiteUrl":"","__proto__":{"polluted":true}}',
    );
    const result = applyProfileUpdate(INITIAL_PROFILE, payload);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("不正なプロパティキーが検出されました。");
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("loads and validates /api/notes/1 response and displays Japanese errors on failure", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: 1, owner: "alice", title: "Alice's Public Note" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    render(<App />);
    fireEvent.click(
      screen.getByRole("button", { name: "ノート取得 (/api/notes/1)" }),
    );
    expect(await screen.findByText(/Alice's Public Note/)).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(new Response("Forbidden", { status: 403 }));
    fireEvent.click(
      screen.getByRole("button", { name: "ノート取得 (/api/notes/1)" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API エラー (403)",
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "bad", owner: "alice" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "ノート取得 (/api/notes/1)" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API レスポンス形式が不正です。",
    );

    fetchMock.mockRejectedValueOnce(new TypeError("Network down"));
    fireEvent.click(
      screen.getByRole("button", { name: "ノート取得 (/api/notes/1)" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API への接続に失敗しました。",
    );
  });
});
