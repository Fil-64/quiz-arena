
"use client";

import { useEffect, useRef, useState } from "react";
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
  current_question_id: string | null;
  question_started_at: string | null;
  question_number: number;
  total_questions: number;
};

type Question = {
  id: string;
  category: string;
  question: string;
  options: string[];
};

export default function RoomPage() {
  const params = useParams();
  const code = String(params.code).toUpperCase();

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);
  const [myId, setMyId] = useState("");
  const [message, setMessage] = useState("Chargement de la salle...");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(20);

  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [answerResult, setAnswerResult] = useState<{
    is_correct: boolean;
    points: number;
  } | null>(null);
  const [answerMessage, setAnswerMessage] = useState("");
  const [answerLoading, setAnswerLoading] = useState(false);

  // Empêche les appels répétés pour une même question sur cet appareil.
  const advanceAttemptRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!supabase) {
      setMessage("Connexion à Supabase impossible.");
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function loadPlayers(roomId: string) {
      const { data, error } = await supabase!
        .from("room_players")
        .select("player_id, score, profiles(username)")
        .eq("room_id", roomId);

      if (error) throw error;

      const formattedPlayers = (data || []).map((item: any) => ({
        player_id: item.player_id,
        score: item.score,
        username: item.profiles?.username || "Joueur",
      }));

      if (active) setPlayers(formattedPlayers);
    }

    async function loadQuestion(questionId: string | null) {
      if (!questionId) {
        if (active) setQuestion(null);
        return;
      }

      const { data, error } = await supabase!
        .from("questions")
        .select("id, category, question, options")
        .eq("id", questionId)
        .single();

      if (error) throw error;
      if (active) setQuestion(data as Question);
    }

    async function refreshRoom(roomId?: string) {
      const query = supabase!
        .from("rooms")
        .select(
          "id, code, category, status, host_id, current_question_id, question_started_at, question_number, total_questions"
        );

      const { data, error } = roomId
        ? await query.eq("id", roomId).single()
        : await query.eq("code", code).single();

      if (error) throw error;
      if (!active) return;

      const currentRoom = data as Room;

      setRoom((previous) => {
        if (
          previous?.current_question_id !== currentRoom.current_question_id
        ) {
          setSelectedAnswer(null);
          setAnswerResult(null);
          setAnswerMessage("");
          setAnswerLoading(false);
        }

        return currentRoom;
      });

      await loadQuestion(currentRoom.current_question_id);
    }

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

        await refreshRoom();

        const { data: roomData, error: roomError } = await supabase!
          .from("rooms")
          .select("id")
          .eq("code", code)
          .single();

        if (roomError) throw roomError;

        await loadPlayers(roomData.id);

        channel = supabase!
          .channel("room-" + roomData.id)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "room_players",
              filter: "room_id=eq." + roomData.id,
            },
            () => {
              loadPlayers(roomData.id).catch(console.error);
            }
          )
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "rooms",
              filter: "id=eq." + roomData.id,
            },
            () => {
              refreshRoom(roomData.id).catch(console.error);
            }
          )
          .subscribe((status, error) => {
            console.log("État Realtime :", status);
            if (error) console.error("Erreur Realtime :", error);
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

  // Compte à rebours synchronisé grâce à l'heure enregistrée dans Supabase.
  useEffect(() => {
    if (!room?.question_started_at || room.status !== "playing") {
      setSecondsLeft(20);
      return;
    }

    function updateTimer() {
      const startedAt = new Date(room!.question_started_at!).getTime();
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSecondsLeft(Math.max(0, 20 - elapsed));
    }

    updateTimer();
    const interval = setInterval(updateTimer, 250);

    return () => clearInterval(interval);
  }, [room?.question_started_at, room?.status]);

  // Passage automatique à la question suivante.
  useEffect(() => {
    if (
      !supabase ||
      !room ||
      room.status !== "playing" ||
      !room.current_question_id ||
      !room.question_started_at
    ) {
      return;
    }

    const deadline =
      new Date(room.question_started_at).getTime() + 20_000;

    if (Date.now() < deadline) return;

    const questionKey = `${room.id}:${room.current_question_id}`;

    if (advanceAttemptRef.current.has(questionKey)) return;

    advanceAttemptRef.current.add(questionKey);

    let active = true;

    async function advanceQuestion() {
      try {
        const { data, error } = await supabase!.rpc(
          "advance_room_question",
          {
            p_room_id: room!.id,
          }
        );

        if (error) throw error;

        if (active && data?.finished) {
          setMessage("La partie est terminée !");
        }
      } catch (error) {
        console.error("Erreur passage à la question suivante :", error);

        if (active) {
          const details =
            error instanceof Error ? error.message : String(error);

          setMessage("Impossible de passer à la question suivante : " + details);
        }
      }
    }

    advanceQuestion();

    return () => {
      active = false;
    };
  }, [
    room?.id,
    room?.status,
    room?.current_question_id,
    room?.question_started_at,
    secondsLeft,
  ]);

  async function startGame() {
    if (!supabase || !room) return;

    setStarting(true);
    setMessage("");

    try {
      const { error } = await supabase.rpc("start_room_game", {
        p_room_id: room.id,
      });

      if (error) throw error;

      setMessage("La partie commence !");
    } catch (error) {
      console.error("Erreur lancement :", error);
      const details =
        error instanceof Error ? error.message : String(error);

      setMessage("Impossible de lancer la partie : " + details);
    } finally {
      setStarting(false);
    }
  }

  async function submitAnswer(index: number) {
    if (
      !supabase ||
      !room ||
      !question ||
      selectedAnswer !== null ||
      answerLoading ||
      secondsLeft <= 0
    ) {
      return;
    }

    setSelectedAnswer(index);
    setAnswerLoading(true);
    setAnswerMessage("");

    try {
      const { data, error } = await supabase.rpc("submit_quiz_answer", {
        p_room_id: room.id,
        p_question_id: question.id,
        p_selected_answer: index,
      });

      if (error) throw error;

      const result = data as {
        is_correct: boolean;
        points: number;
      };

      setAnswerResult(result);
      setAnswerMessage(
        result.is_correct
          ? `Bonne réponse ! Tu gagnes ${result.points} points ! 🎉`
          : "Mauvaise réponse ! Essaie la prochaine question."
      );

      const { data: updatedPlayers, error: playersError } = await supabase
        .from("room_players")
        .select("player_id, score, profiles(username)")
        .eq("room_id", room.id);

      if (!playersError && updatedPlayers) {
        setPlayers(
          updatedPlayers.map((item: any) => ({
            player_id: item.player_id,
            score: item.score,
            username: item.profiles?.username || "Joueur",
          }))
        );
      }
    } catch (error) {
      console.error("Erreur réponse :", error);
      const details =
        error instanceof Error ? error.message : String(error);

      setSelectedAnswer(null);
      setAnswerMessage(details);
    } finally {
      setAnswerLoading(false);
    }
  }

  const sortedPlayers = [...players].sort(
    (a, b) => b.score - a.score
  );

  return (
    <main className="page-shell">
      <nav className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">Q</span> QUIZ <b>ARENA</b>
        </a>
        <span className="online-pill">
          <i />{" "}
          {room?.status === "playing"
            ? "Partie en cours"
            : room?.status === "finished"
            ? "Partie terminée"
            : "Salle d'attente"}
        </span>
      </nav>

      <section className="hero">
        <div className="arena-card">
          {loading ? (
            <h2>Chargement...</h2>
          ) : room ? (
            <>
              {room.status === "waiting" ? (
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
                  <p>Catégorie : questions aléatoires parmi les six catégories</p>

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
                      {player.player_id === room.host_id && <span>👑 Hôte</span>}
                    </div>
                  ))}

                  {players.length === 0 && (
                    <p>Pas encore de joueur dans cette salle.</p>
                  )}

                  {myId === room.host_id ? (
                    <button
                      className="primary-button"
                      onClick={startGame}
                      disabled={starting || players.length === 0}
                    >
                      {starting ? "Lancement..." : "Lancer la partie"}
                      <span>→</span>
                    </button>
                  ) : (
                    <p>En attente du lancement par l'hôte...</p>
                  )}
                </>
              ) : room.status === "playing" ? (
                <>
                  <span className="step-label">
                    QUESTION {room.question_number} / {room.total_questions}
                  </span>

                  <h2>La partie est lancée !</h2>

                  <div
                    style={{
                      fontSize: "42px",
                      fontWeight: "bold",
                      textAlign: "center",
                      color: secondsLeft === 0 ? "#d33" : "#7657e8",
                      margin: "20px",
                    }}
                  >
                    00:{String(secondsLeft).padStart(2, "0")}
                  </div>

                  {question ? (
                    <>
                      <p style={{ fontWeight: "bold" }}>
                        Catégorie : {question.category}
                      </p>
                      <h2>{question.question}</h2>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "12px",
                          marginTop: "24px",
                        }}
                      >
                        {question.options.map((option, index) => {
                          const isSelected = selectedAnswer === index;
                          const isCorrectAnswer =
                            answerResult?.is_correct && isSelected;
                          const isWrongAnswer =
                            answerResult &&
                            !answerResult.is_correct &&
                            isSelected;

                          return (
                            <button
                              key={index}
                              type="button"
                              className="notice"
                              onClick={() => submitAnswer(index)}
                              disabled={
                                selectedAnswer !== null ||
                                answerLoading ||
                                secondsLeft <= 0
                              }
                              style={{
                                padding: "18px",
                                textAlign: "center",
                                fontWeight: "bold",
                                cursor:
                                  selectedAnswer !== null || secondsLeft <= 0
                                    ? "not-allowed"
                                    : "pointer",
                                border: isCorrectAnswer
                                  ? "3px solid #16a34a"
                                  : isWrongAnswer
                                  ? "3px solid #dc2626"
                                  : "2px solid transparent",
                                background: isCorrectAnswer
                                  ? "#dcfce7"
                                  : isWrongAnswer
                                  ? "#fee2e2"
                                  : "white",
                                color: "#222",
                                opacity:
                                  selectedAnswer !== null && !isSelected
                                    ? 0.6
                                    : 1,
                              }}
                            >
                              {String.fromCharCode(65 + index)}. {option}
                            </button>
                          );
                        })}
                      </div>

                      {answerLoading && (
                        <p style={{ marginTop: "20px" }}>
                          Vérification de ta réponse...
                        </p>
                      )}

                      {answerMessage && (
                        <p
                          className="notice"
                          role="status"
                          style={{ marginTop: "20px", fontWeight: "bold" }}
                        >
                          {answerMessage}
                        </p>
                      )}

                      {selectedAnswer !== null &&
                        !answerResult &&
                        !answerLoading && <p>Réponse envoyée.</p>}

                      {selectedAnswer === null && secondsLeft > 0 && (
                        <p style={{ marginTop: "20px" }}>
                          Choisis ta réponse !
                        </p>
                      )}
                    </>
                  ) : (
                    <p>Chargement de la question...</p>
                  )}

                  {secondsLeft === 0 && (
                    <p className="notice">
                      Temps écoulé ! Préparation de la question suivante...
                    </p>
                  )}

                  <div className="separator">
                    <span /> TON SCORE <span />
                  </div>
                  <h2 style={{ textAlign: "center" }}>
                    {players.find((player) => player.player_id === myId)?.score ?? 0} points
                  </h2>
                </>
              ) : room.status === "finished" ? (
                <>
                  <span className="step-label">QUIZ ARENA</span>
                  <h2 style={{ textAlign: "center" }}>
                    🏆 Partie terminée !
                  </h2>
                  <p style={{ textAlign: "center" }}>
                    Voici le classement final des joueurs.
                  </p>

                  <div className="separator">
                    <span /> CLASSEMENT FINAL <span />
                  </div>

                  {sortedPlayers.map((player, index) => (
                    <div
                      key={player.player_id}
                      className="notice"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "10px",
                        padding: "16px",
                      }}
                    >
                      <strong>
                        {index === 0
                          ? "🥇"
                          : index === 1
                          ? "🥈"
                          : index === 2
                          ? "🥉"
                          : `${index + 1}.`}{" "}
                        {player.username}
                        {player.player_id === myId ? " (toi)" : ""}
                      </strong>
                      <strong>{player.score} points</strong>
                    </div>
                  ))}

                  <a
                    className="primary-button"
                    href="/"
                    style={{
                      display: "block",
                      textAlign: "center",
                      textDecoration: "none",
                      marginTop: "24px",
                    }}
                  >
                    Retour à l'accueil →
                  </a>
                </>
              ) : (
                <h2>État de la salle : {room.status}</h2>
              )}
            </>
          ) : (
            <h2>{message}</h2>
          )}

          {message && !loading && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </div>
      </section>

      <footer>© 2026 QUIZ ARENA</footer>
    </main>
  );
}

