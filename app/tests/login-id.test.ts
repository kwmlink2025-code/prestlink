import { describe, expect, it } from "vitest";
import { toLoginEmail, displayId, canReceiveMail, checkPassword, ID_DOMAIN } from "../src/lib/login-id";

describe("ログインID", () => {
  it("短いIDは内部メールに変換し、表示ではIDに戻す", () => {
    expect(toLoginEmail(" Admin ")).toBe(`admin@${ID_DOMAIN}`);
    expect(displayId(`admin@${ID_DOMAIN}`)).toBe("admin");
  });
  it("メールアドレスはそのまま(小文字化)", () => {
    expect(toLoginEmail("Taro@Example.co.jp")).toBe("taro@example.co.jp");
    expect(displayId("taro@example.co.jp")).toBe("taro@example.co.jp");
  });
  it("不正な形式は拒否", () => {
    for (const v of ["", "ab", "あいう", "a b c", "-abc", "x@", "@x.jp"]) expect(toLoginEmail(v)).toBeNull();
  });
  it("実在しないドメインにはリセットメールを送らない", () => {
    expect(canReceiveMail(`admin@${ID_DOMAIN}`)).toBe(false);
    expect(canReceiveMail("admin@prestlink-demo.example")).toBe(false);
    expect(canReceiveMail("taro@example.co.jp")).toBe(true);
  });
  it("パスワードは6文字以上", () => {
    expect(checkPassword("12345")).not.toBeNull();
    expect(checkPassword("123456")).toBeNull();
  });
});
