
"use client";

import { useState } from "react";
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
  const [category, setCategory] = useState("Mix général");
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [createdCode, setCreatedCode] = useState("");
  const [loading, setLoading] = useState(false);
  async function testAnonymousLogin() {
  if (!supabase) {
    setMessage("Supabase non configuré.");
    return;
  }

  const { data, error } =
    await supabase.auth.signInAnonymously();

  if (error) {
    setMessage("Erreur de connexion : " + error.message);
    return;
  }

  setMessage(
    data.session
      ? "Connexion anonyme réussie !"
      : "Aucune session reçue."
  );
}

  async function createRoom() {
    setMessage("");
    setCreatedCode("");
    setLoading(true);

    try {
      if (!supabase) {
        throw new Error("Configuration Supabase introuvable.");
      }

      // Connexion anonyme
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

      if (!user) {
        throw new Error("Impossible de créer ton profil joueur.");
      }

      // Création du profil
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            username: "Joueur-" + user.id.slice(0, 6),
          },
          { onConflict: "id" }
        );

      if (profileError) throw profileError;

      // Création du code de salle
      const code = crypto.randomUUID()
        .replace(/-/g, "")
        .slice(0, 6)
        .toUpperCase();

      const { data: checkSession } =
  await supabase.auth.getSession();

console.log("SESSION :", checkSession.session);
console.log("USER ID :", user.id);
console.log("HOST ID :", user.id);
      // Création du salon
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

      setCreatedCode(room.code);
      setMessage("Ta salle a été créée avec succès !");
    } catch (error: any) {
  console.error("Erreur complète :", error);

  setMessage(
    "ERREUR : " +
    JSON.stringify({
      message: error?.message,
      code: error?.code,
      details: error?.details,
      hint: error?.hint
    })
  );
} finally {
      setLoading(false);
    }
  }

  async function joinRoom() {
    setMessage("");

    if (!supabase) {
      setMessage("Configuration Supabase introuvable.");
      return;
    }

    const code = roomCode.trim().toUpperCase();

    if (!code) {
      setMessage("Entre d’abord le code de ta salle.");
      return;
    }

    const { data, error } = await supabase
      .from("rooms")
      .select("id, code, category, status")
      .eq("code", code)
      .maybeSingle();

    if (error) {
      setMessage("Erreur : " + error.message);
    } else if (!data) {
      setMessage("Aucune salle trouvée avec ce code.");
    } else {
      setMessage(
        `Salle trouvée ! Catégorie : ${data.category}. Le jeu multijoueur sera activé à l'étape suivante.`
      );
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
           <button onClick={testAnonymousLogin}>
  Tester la connexion anonyme
</button>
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
