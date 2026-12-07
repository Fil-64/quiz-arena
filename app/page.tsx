
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const categories = [
  "Mix général",
  "Sciences",
  "Histoire",
  "Géographie",
  "Arts & culture",
  "Sport",
];

export default function Home() {
  const router = useRouter();
  const [category, setCategory] = useState("Mix général");
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [createdCode, setCreatedCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const codeFromUrl = params.get("code");

  if (codeFromUrl) {
    setRoomCode(codeFromUrl.toUpperCase());
  }
}, []);

  async function createRoom() {
    setMessage("");
    setCreatedCode("");
    setLoading(true);
if (!username.trim()) {
  setMessage("Choisis un pseudo avant de continuer.");
  setLoading(false);
  return;
}
    try {
      if (!supabase) {
        throw new Error("Configuration Supabase introuvable.");
      }

      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      let user = sessionData.session?.user ?? null;

      if (!user) {
        const { data, error } =
          await supabase.auth.signInAnonymously();

        if (error) throw error;
        user = data.user;
      }

      if (!user) {
        throw new Error("Connexion anonyme impossible.");
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
           username: username.trim(),
          },
          { onConflict: "id" }
        );

      if (profileError) throw profileError;

      const code = crypto.randomUUID()
        .replace(/-/g, "")
        .slice(0, 6)
        .toUpperCase();

      const { data: room, error: roomError } = await supabase
        .from("rooms")
        .insert({
          code,
          host_id: user.id,
          category,
        })
        .select("id, code, category, status")
        .single();

    if (roomError) throw roomError;

// Ajouter automatiquement le créateur comme premier joueur
const { error: playerError } = await supabase
  .from("room_players")
  .insert({
    room_id: room.id,
    player_id: user.id,
    score: 0,
  });

if (playerError) throw playerError;

setCreatedCode(room.code);
console.log("Code de la salle :", room.code);
router.push(`/room/${room.code}`);
   } catch (error: any) {
  console.error("ERREUR REJOINDRE SALLE :", error);

  const details =
    error?.message ||
    error?.details ||
    error?.hint ||
    JSON.stringify(error) ||
    String(error);

  setMessage("Impossible de rejoindre la salle : " + details);
} finally {
      setLoading(false);
    }
  }

 

async function joinRoom() {
  setMessage("");
  setLoading(true);

  try {
    if (!supabase) {
      throw new Error("Configuration Supabase introuvable.");
    }

    if (!username.trim()) {
      throw new Error("Choisis un pseudo avant de rejoindre une salle.");
    }

    const code = roomCode.trim().toUpperCase();

    if (!code) {
      throw new Error("Entre le code de ta salle.");
    }

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    let user = sessionData.session?.user ?? null;

    if (!user) {
      const { data, error } =
        await supabase.auth.signInAnonymously();

      if (error) throw error;
      user = data.user;
    }

    if (!user) {
      throw new Error("Connexion anonyme impossible.");
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          username: username.trim(),
        },
        { onConflict: "id" }
      );

    if (profileError) throw profileError;

    const { data: room, error: roomError } = await supabase
      .from("rooms")
      .select("id, code, category, status")
      .eq("code", code)
      .maybeSingle();

    if (roomError) throw roomError;

    if (!room) {
      throw new Error("Aucune salle trouvée avec ce code.");
    }

    if (room.status !== "waiting") {
      throw new Error("Cette salle n'accepte plus de joueurs.");
    }

    const { data: existingPlayer, error: existingError } =
      await supabase
        .from("room_players")
        .select("id")
        .eq("room_id", room.id)
        .eq("player_id", user.id)
        .maybeSingle();

    if (existingError) throw existingError;

    if (!existingPlayer) {
      const { error: insertError } = await supabase
        .from("room_players")
        .insert({
          room_id: room.id,
          player_id: user.id,
        });

      if (insertError) throw insertError;
    }

   router.push(`/room/${code}`);

  } catch (error) {
    console.error("Erreur complète lors de la connexion :", error);

    const details =
      error && typeof error === "object"
        ? JSON.stringify(error, Object.getOwnPropertyNames(error))
        : String(error);

    if (details.includes("Ce pseudo est déjà utilisé dans cette salle")) {
  setMessage("Ce pseudo est déjà utilisé dans cette salle. Choisis-en un autre !");
} else {
  setMessage("Impossible de rejoindre la salle : " + details);
}

  } finally {
    setLoading(false);
  }
}


  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark">Q</span> QUIZ <b>ARENA</b>
        </a>
        <span className="online-pill"><i /> Arène de quiz</span>
      </nav>

      <section className="hero">
        <div className="eyebrow">
          <span>✦</span> LE SAVOIR DEVIENT UN JEU
        </div>

        <h1>
          À toi de jouer.<br />
          <span>À vous de briller.</span>
        </h1>

        <p className="intro">
          Défie tes amis, teste tes connaissances et grimpe au classement.
          La prochaine victoire est peut-être la tienne !
        </p>

        <div className="arena-card">
          <div className="card-heading">
            <div>
              <span className="step-label">01 / PRÉPARE TON DÉFI</span>
              <h2>Choisis ta catégorie</h2>
            </div>
            <span className="sparkle">✳</span>
          </div>

          <div className="username-field">
            <label htmlFor="username">Ton pseudo</label>
            <input
              id="username"
              type="text"
              placeholder="Exemple : SuperJoueur"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={15}
            />
          </div>
          <div className="categories">
            {categories.map((item, index) => (
              <button
                key={item}
                className={`category ${
                  category === item ? "selected" : ""
                }`}
                onClick={() => setCategory(item)}
              >
                <span className="category-icon">
                  {["🎯", "🧪", "🏛️", "🌍", "🎨", "🏆"][index]}
                </span>
                <span>{item}</span>
                {category === item && <span className="check">✓</span>}
              </button>
            ))}
          </div>

          <button
            className="primary-button"
            onClick={createRoom}
            disabled={loading}
          >
            {loading ? "Création en cours..." : "Créer une partie"}
            <span>→</span>
          </button>

          {createdCode && (
            <div className="notice">
              <strong>Ton code de salle :</strong>
              <h2>{createdCode}</h2>
              <button
                onClick={() => navigator.clipboard.writeText(createdCode)}
              >
                Copier le code
              </button>
              <p>Envoie ce code à tes amis pour les inviter !</p>
            </div>
          )}

          <div className="separator">
            <span /> OU REJOINDRE UNE SALLE <span />
          </div>

          <div className="join-row">
            <input
              aria-label="Code de la salle"
              placeholder="Entre le code de la salle"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              maxLength={8}
            />
            <button className="join-button" onClick={joinRoom}>
              Rechercher
            </button>
          </div>

          {message && <p className="notice" role="status">{message}</p>}
        </div>

        <div className="features">
          <div><span>⚡</span><b>Rapide</b><small>Des manches rythmées</small></div>
          <div><span>👥</span><b>Entre amis</b><small>Jouez ensemble</small></div>
          <div><span>🏅</span><b>Compétitif</b><small>Visez le sommet</small></div>
        </div>
      </section>

      <footer>
        © 2026 QUIZ ARENA
        <span>FAIS CHAUFFER TES NEURONES ✦</span>
      </footer>
    </main>
  );
}
