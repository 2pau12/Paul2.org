import Foundation

/// The words of the parts that are drawn by the app itself (calls, notifications), in the language chosen in Nefima.
/// Same wording as the web part (messenger-src/i18n).
enum Words {
    /// English, Dutch, French, German, Romanian, Italian
    private static func w(_ en: String, _ nl: String, _ fr: String, _ de: String, _ ro: String, _ it: String) -> String {
        switch Store.language {
        case "nl": return nl
        case "fr": return fr
        case "de": return de
        case "ro": return ro
        case "it": return it
        default: return en
        }
    }

    // calls
    static var incomingVoice: String { w("Incoming voice call", "Inkomend spraakgesprek", "Appel vocal entrant", "Eingehender Sprachanruf", "Apel vocal primit", "Chiamata vocale in arrivo") }
    static var incomingVideo: String { w("Incoming video call", "Inkomend videogesprek", "Appel vidéo entrant", "Eingehender Videoanruf", "Apel video primit", "Videochiamata in arrivo") }
    static var accept: String { w("Accept", "Accepteren", "Accepter", "Annehmen", "Acceptă", "Accetta") }
    static var decline: String { w("Decline", "Weigeren", "Refuser", "Ablehnen", "Refuză", "Rifiuta") }
    static var mute: String { w("Mute", "Dempen", "Couper le micro", "Stummschalten", "Oprește microfonul", "Silenzia") }
    static var unmute: String { w("Unmute", "Microfoon aan", "Réactiver le micro", "Stummschaltung aufheben", "Pornește microfonul", "Riattiva microfono") }
    static var speaker: String { w("Speaker", "Luidspreker", "Haut-parleur", "Lautsprecher", "Difuzor", "Vivavoce") }
    static var camera: String { w("Camera", "Camera", "Caméra", "Kamera", "Cameră", "Fotocamera") }
    static var flip: String { w("Switch camera", "Andere camera", "Changer de caméra", "Kamera wechseln", "Schimbă camera", "Cambia fotocamera") }
    static var chess: String { w("Play chess", "Schaken", "Jouer aux échecs", "Schach spielen", "Joacă șah", "Gioca a scacchi") }
    static var hangUp: String { w("Hang up", "Ophangen", "Raccrocher", "Auflegen", "Închide apelul", "Riaggancia") }
    static var minimize: String { w("Minimize", "Verkleinen", "Réduire", "Verkleinern", "Micșorează", "Riduci") }
    static var ringing: String { w("Ringing…", "Gaat over…", "Ça sonne…", "Klingelt…", "Sună…", "Sta squillando…") }
    static var connecting: String { w("Connecting…", "Verbinden…", "Connexion…", "Verbinden…", "Se conectează…", "Connessione…") }
    static var reconnecting: String { w("Reconnecting…", "Opnieuw verbinden…", "Reconnexion…", "Neu verbinden…", "Se reconectează…", "Riconnessione…") }
    static var ended: String { w("Call ended", "Gesprek beëindigd", "Appel terminé", "Anruf beendet", "Apel încheiat", "Chiamata terminata") }
    static var noAnswer: String { w("No answer", "Geen antwoord", "Pas de réponse", "Keine Antwort", "Niciun răspuns", "Nessuna risposta") }
    static var elsewhere: String { w("Answered on another device", "Opgenomen op een ander apparaat", "Répondu sur un autre appareil", "Auf einem anderen Gerät angenommen", "S-a răspuns pe alt dispozitiv", "Risposto su un altro dispositivo") }
    static var onHold: String { w("On hold", "In de wacht", "En attente", "Gehalten", "În așteptare", "In attesa") }
    static var encrypted: String { w("End-to-end encrypted", "End-to-end versleuteld", "Chiffré de bout en bout", "Ende-zu-Ende-verschlüsselt", "Criptat integral", "Crittografia end-to-end") }
    static var backToCall: String { w("Tap to go back to the call", "Tik om terug te gaan naar het gesprek", "Touche pour revenir à l’appel", "Tippen, um zum Anruf zurückzukehren", "Atinge ca să revii la apel", "Tocca per tornare alla chiamata") }
    static var sharingScreen: String { w("Sharing screen", "Deelt scherm", "Partage d’écran", "Teilt Bildschirm", "Partajează ecranul", "Condivisione schermo") }
    static var cantConnect: String { w("Couldn’t connect. Check your internet.", "Verbinden lukt niet. Controleer je internet.", "Connexion impossible. Vérifie ton internet.", "Verbindung fehlgeschlagen. Prüfe dein Internet.", "Nu s-a putut conecta. Verifică internetul.", "Connessione non riuscita. Controlla internet.") }
    static var offline: String { w("Can’t reach the server. Check your connection.", "Kan de server niet bereiken. Controleer je verbinding.", "Impossible de joindre le serveur. Vérifie ta connexion.", "Der Server ist nicht erreichbar. Prüfe deine Verbindung.", "Nu ne putem conecta la server. Verifică-ți conexiunea.", "Impossibile raggiungere il server. Controlla la connessione.") }
    static var needMic: String { w("Nefima needs your microphone for calls. Turn it on in Settings.", "Nefima heeft je microfoon nodig om te bellen. Zet hem aan in Instellingen.", "Nefima a besoin de ton micro pour les appels. Active-le dans Réglages.", "Nefima braucht dein Mikrofon zum Telefonieren. Schalte es in den Einstellungen ein.", "Nefima are nevoie de microfon pentru apeluri. Activează-l în Configurări.", "Nefima ha bisogno del microfono per le chiamate. Attivalo in Impostazioni.") }
    static var needCamera: String { w("Nefima needs your camera for video calls. Turn it on in Settings.", "Nefima heeft je camera nodig voor videogesprekken. Zet hem aan in Instellingen.", "Nefima a besoin de ta caméra pour les appels vidéo. Active-la dans Réglages.", "Nefima braucht deine Kamera für Videoanrufe. Schalte sie in den Einstellungen ein.", "Nefima are nevoie de cameră pentru apelurile video. Activeaz-o în Configurări.", "Nefima ha bisogno della fotocamera per le videochiamate. Attivala in Impostazioni.") }
    static var openSettings: String { w("Open Settings", "Open Instellingen", "Ouvrir Réglages", "Einstellungen öffnen", "Deschide Configurări", "Apri Impostazioni") }
    static var group: String { w("Group", "Groep", "Groupe", "Gruppe", "Grup", "Gruppo") }
    static var someone: String { w("Someone", "Iemand", "Quelqu’un", "Jemand", "Cineva", "Qualcuno") }

    // notifications
    static var newMessage: String { w("New message", "Nieuw bericht", "Nouveau message", "Neue Nachricht", "Mesaj nou", "Nuovo messaggio") }
    static var photo: String { w("Photo", "Foto", "Photo", "Foto", "Fotografie", "Foto") }
    static var video: String { w("Video", "Video", "Vidéo", "Video", "Video", "Video") }
    static var reply: String { w("Reply", "Beantwoorden", "Répondre", "Antworten", "Răspunde", "Rispondi") }
    static var send: String { w("Send", "Versturen", "Envoyer", "Senden", "Trimite", "Invia") }
    static var message: String { w("Message", "Bericht", "Message", "Nachricht", "Mesaj", "Messaggio") }
    static var markRead: String { w("Mark as read", "Markeer als gelezen", "Marquer comme lu", "Als gelesen markieren", "Marchează ca citit", "Segna come letto") }
    static var callBack: String { w("Call back", "Terugbellen", "Rappeler", "Zurückrufen", "Sună înapoi", "Richiama") }
    static var missedCall: String { w("Missed call", "Gemiste oproep", "Appel manqué", "Verpasster Anruf", "Apel pierdut", "Chiamata persa") }
    static var notSent: String { w("Message not sent. Open Nefima and try again.", "Bericht niet verstuurd. Open Nefima en probeer het opnieuw.", "Message non envoyé. Ouvre Nefima et réessaie.", "Nachricht nicht gesendet. Öffne Nefima und versuch es noch mal.", "Mesajul nu a fost trimis. Deschide Nefima și încearcă din nou.", "Messaggio non inviato. Apri Nefima e riprova.") }

    // small dialogs
    static var ok: String { "OK" }
    static var cancel: String { w("Cancel", "Annuleren", "Annuler", "Abbrechen", "Anulează", "Annulla") }
}
