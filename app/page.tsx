 "use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

const categories = ["Mix général", "Sciences", "Histoire", "Géographie", "Arts & culture", "Sport"];

export default function Home() {
  const [category, setCategory] = useState("Mix général");
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");

  
async function createRoom() {
  setMessage("");

  if (!supabase) {
    setMessage("Configuration Supabase introuvable.");
    return;
  }

  const { error } = await supabase
    .from("questions")
    .select("id")
    .limit(1);

  if (error) {
    setMessage("Connexion impossible : " + error.message);
    return;
  }

  setMessage("Bravo ! QUIZ ARENA communique avec Supabase !");
}

  function joinRoom() {
    setMessage(roomCode.trim()
      ? `Le code ${roomCode.trim().toUpperCase()} sera vérifié lorsque les salles multijoueurs seront activées.`
      : "Entre d’abord le code de ta salle.");
  }

  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="#"><span className="brand-mark">Q</span> QUIZ <b>ARENA</b></a>
        <span className="online-pill"><i /> Arène de quiz</span>
      </nav>

      <section className="hero">
        <div className="eyebrow"><span>✦</span> LE SAVOIR DEVIENT UN JEU</div>
        <h1>À toi de jouer.<br /><span>À vous de briller.</span></h1>
        <p className="intro">Défie tes amis, teste tes connaissances et grimpe au classement. La prochaine victoire est peut-être la tienne !</p>

        <div className="arena-card">
          <div className="card-heading">
            <div><span className="step-label">01 / PRÉPARE TON DÉFI</span><h2>Choisis ta catégorie</h2></div>
            <span className="sparkle">✳</span>
          </div>
          <div className="categories">
            {categories.map((item, index) => (
              <button key={item} className={`category ${category === item ? "selected" : ""}`} onClick={() => setCategory(item)}>
                <span className="category-icon">{["🎯", "🧪", "🏛️", "🌍", "🎨", "🏆"][index]}</span>
                <span>{item}</span>
                {category === item && <span className="check">✓</span>}
              </button>
            ))}
          </div>
          <button className="primary-button" onClick={createRoom}>Tester la connexion <span>→</span></button>
          <div className="separator"><span /> OU REJOINDRE UNE SALLE <span /></div>
          <div className="join-row">
            <input aria-label="Code de la salle" placeholder="Entre le code de la salle" value={roomCode} onChange={(e) => setRoomCode(e.target.value)} maxLength={8} />
            <button className="join-button" onClick={joinRoom}>Rejoindre</button>
          </div>
          {message && <p className="notice" role="status">{message}</p>}
        </div>
        <div className="features">
          <div><span>⚡</span><b>Rapide</b><small>Des manches rythmées</small></div>
          <div><span>👥</span><b>Entre amis</b><small>Jouez ensemble</small></div>
          <div><span>🏅</span><b>Compétitif</b><small>Visez le sommet</small></div>
        </div>
      </section>
      <footer>© 2026 QUIZ ARENA <span>FAIS CHAUFFER TES NEURONES ✦</span></footer>
    </main>
  );
}
