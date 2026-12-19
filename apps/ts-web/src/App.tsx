import { type FormEvent, useState } from "react";
import "./App.css";
import {
  applyProfileUpdate,
  isSafeHttpUrl,
  type Note,
  NoteResponseSchema,
  type UserProfile,
} from "./security/schemas";

const INITIAL_PROFILE: UserProfile = {
  displayName: "Alice",
  bio: "DevSecOps 学習ラボのサンプルプロフィールです。",
  websiteUrl: "https://example.com",
  role: "user",
};

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(INITIAL_PROFILE);
  const [displayName, setDisplayName] = useState(INITIAL_PROFILE.displayName);
  const [bio, setBio] = useState(INITIAL_PROFILE.bio);
  const [websiteUrl, setWebsiteUrl] = useState(INITIAL_PROFILE.websiteUrl);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [note, setNote] = useState<Note | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = applyProfileUpdate(profile, {
      displayName,
      bio,
      websiteUrl,
    });
    if (!result.ok) {
      setProfileError(result.error);
      return;
    }
    setProfile(result.profile);
    setProfileError(null);
  };

  const handleLoadNote = async () => {
    setApiError(null);
    setNote(null);
    try {
      const response = await fetch("/api/notes/1", {
        headers: {
          "X-User": "alice",
        },
      });
      if (!response.ok) {
        setApiError(`API エラー (${response.status})`);
        return;
      }
      const data: unknown = await response.json();
      const parsed = NoteResponseSchema.safeParse(data);
      if (!parsed.success) {
        setApiError("API レスポンス形式が不正です。");
        return;
      }
      setNote(parsed.data);
    } catch {
      setApiError("API への接続に失敗しました。");
    }
  };

  return (
    <main className="app-container">
      <header className="app-header">
        <h1>DevSecOps 学習ラボ</h1>
        <p>厳格な CSP と入力バリデーションを備えたフロントエンド SPA</p>
      </header>

      <section className="card" aria-labelledby="profile-heading">
        <h2 id="profile-heading">プロフィール</h2>
        <div className="profile-summary">
          <p>
            <strong>表示名:</strong> {profile.displayName}
          </p>
          <p>
            <strong>ロール:</strong> {profile.role}
          </p>
          <p>{profile.bio}</p>
          {isSafeHttpUrl(profile.websiteUrl) && (
            <p>
              <strong>Website:</strong>{" "}
              <a
                href={profile.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {profile.websiteUrl}
              </a>
            </p>
          )}
        </div>

        <form className="profile-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="displayName">Display Name</label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              rows={3}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="websiteUrl">Website URL</label>
            <input
              id="websiteUrl"
              type="text"
              value={websiteUrl}
              onChange={(event) => setWebsiteUrl(event.target.value)}
            />
          </div>

          <button type="submit" className="btn">
            更新
          </button>
        </form>

        {profileError && (
          <div role="alert" className="alert">
            {profileError}
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="note-heading">
        <h2 id="note-heading">バックエンド API 連携</h2>
        <button type="button" className="btn" onClick={handleLoadNote}>
          ノート取得 (/api/notes/1)
        </button>

        {apiError && (
          <div role="alert" className="alert">
            {apiError}
          </div>
        )}

        {note && (
          <div className="note-box">
            <p>
              <strong>ID:</strong> {note.id}
            </p>
            <p>
              <strong>所有者:</strong> {note.owner}
            </p>
            <p>
              <strong>タイトル:</strong> {note.title}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
