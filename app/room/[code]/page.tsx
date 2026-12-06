
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { QRCodeSVG } from "qrcode.react";

type Player = {
  player_id: string;
  score: number;
  username: string;
};

type Room = {
  id: string;
  code: string;
  category: string;
  status: string;
  host_id: string | null;
};

export default function RoomPage() {
  const params = useParams();
  const code = String(params.code).toUpperCase();

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [myId, setMyId] = useState("");
  const [message, setMessage] = useState("Chargement de la salle...");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setMessage("Connexion à Supabase impossible.");
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function loadRoom() {
      try {
        const { data: sessionData, error: sessionError } =
          await supabase!.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
          throw new Error("Reconnecte-toi depuis la page d'accueil.");
        }

        if (active) setMyId(user.id);

        const { data: roomData, error: roomError } = await supabase!
          .from("rooms")
          .select("id, code, category, status, host_id")
          .eq("code", code)
          .maybeSingle();

       if (roomError) throw roomError;
if (!roomData) throw new Error("Salle introuvable.");

const currentRoom = roomData;

if (!active) return;
setRoom(currentRoom);

        async function loadPlayers() {
          const { data, error } = await supabase!
            .from("room_players")
            .select("player_id, score, profiles(username)")
            .eq("room_id", currentRoom.id);
          if (error) throw error;

          const formattedPlayers = (data || []).map((item: any) => ({
            player_id: item.player_id,
            score: item.score,
            username: item.profiles?.username || "Joueur",
          }));

          if (active) setPlayers(formattedPlayers);
        }

        await loadPlayers();

        channel = supabase!
         .channel("room-" + currentRoom.id)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "room_players",
             filter: "room_id=eq." + currentRoom.id,
            },
            () => {
              loadPlayers().catch((error) => {
                console.error(error);
              });
            }
                   )
          .subscribe((status, error) => {
            console.log("État Realtime :", status);

            if (error) {
              console.error("Erreur Realtime :", error);
            }
          });

        if (active) setMessage("");
      } catch (error) {
        console.error("Erreur salle :", error);
        const details =
          error instanceof Error ? error.message : String(error);

        if (active) setMessage(details);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRoom();

    return () => {
      active = false;
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [code]);

  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">Q</span> QUIZ <b>ARENA</b>
        </a>
        <span className="online-pill"><i /> Salle d'attente</span>
      </nav>

      <section className="hero">
        <div className="arena-card">
          {loading ? (
            <h2>Chargement...</h2>
          ) : room ? (
            <>
              <div className="card-heading">
                <div>
                  <span className="step-label">TA SALLE DE JEU</span>
                  <h2>En attente des joueurs</h2>
                </div>
                <span className="sparkle">✳</span>
              </div>

              <p>Code de la salle</p>
              <h1>{room.code}</h1>
              <p>Catégorie : {room.category}</p>
              <div
  style={{
    background: "white",
    padding: "20px",
    borderRadius: "16px",
    margin: "20px auto",
    textAlign: "center",
    maxWidth: "260px",
  }}
>
  <p style={{ color: "#333", fontWeight: "bold" }}>
    Scanne ce QR Code pour rejoindre la salle
  </p>

  <QRCodeSVG
    value={`https://quiz-arena-rtvm.vercel.app/?code=${room.code}`}
    size={200}
    level="H"
    includeMargin
  />

  <p style={{ color: "#555", fontSize: "13px" }}>
    Scanne avec l'appareil photo de ton téléphone
  </p>
</div>

              <div className="separator">
                <span /> JOUEURS PRÉSENTS ({players.length}) <span />
              </div>

              {players.map((player) => (
                <div
                  key={player.player_id}
                  className="notice"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "10px",
                  }}
                >
                  <strong>
                    {player.username}
                    {player.player_id === myId ? " (toi)" : ""}
                  </strong>

                  {player.player_id === room.host_id && (
                    <span>👑 Hôte</span>
                  )}
                </div>
              ))}

              {players.length === 0 && (
                <p>Pas encore de joueur dans cette salle.</p>
              )}

              {myId === room.host_id ? (
                <button className="primary-button" disabled>
                  Lancer la partie (bientôt disponible)
                </button>
              ) : (
                <p>En attente du lancement par l'hôte...</p>
              )}
            </>
          ) : (
            <h2>{message}</h2>
          )}

          {message && !loading && room && (
            <p className="notice" role="status">{message}</p>
          )}
        </div>
      </section>

      <footer>© 2026 QUIZ ARENA</footer>
    </main>
  );
}

