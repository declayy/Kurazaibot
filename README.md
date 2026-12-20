# Kurazai bot

Website und Dashboard unter https://kurazai.duckdns.org
[Einladung für Discord](https://discord.com/oauth2/authorize?client_id=1583651376435822715&scope=bot%20applications.commands&permissions=286379088)

## Einrichtung

1. Im Discord Developer Portal unter OAuth2 die Redirect-URL https://kurazai.duckdns.org/callback speichern. Unter Bot den Server Members Intent aktivieren. Der Bot braucht keinen Message Content Intent.
2. Bot einladen, dann als Server-Admin mit Discord auf der Website anmelden. Alternativ in Discord /setup nutzen. Nur im Dashboard lassen sich einzelne Kanäle wieder abwählen. Den XP-Ranglistenkanal wählst du ausschließlich unter Settings → Level & XP.
3. Für join einen vorhandenen Sprachkanal auswählen. Neue Räume übernehmen dessen Kategorie und Berechtigungen. Der Ersteller erhält zusätzlich nur in seinem neuen Talk „Kanäle verwalten“ und „Verbinden“. Damit kann er die Kanalberechtigungen direkt in Discord öffnen oder schließen. Der Bot braucht Zugriff, Verbinden, Kanäle verwalten und Mitglieder verschieben. Leere erstellte Räume werden gelöscht.
4. Für count einen separaten Sprachkanal wählen. Sein Name wird standardmäßig alle sechs Minuten auf die Mitgliederzahl inklusive Bots aktualisiert. Beim Abschalten bleibt der letzte Name stehen.
5. Für logs einen privaten Textkanal und für live einen Ankündigungskanal wählen. Der Bot braucht jeweils Sicht- und Schreibrechte. Logs umfassen Ein- und Austritte, Talk-Wechsel und erkannte Nachrichtenänderungen und Löschungen ohne Inhalt.
6. Im Dashboard unter Twitch die Client ID und das Client Secret einer vertraulichen [Twitch-Anwendung](https://dev.twitch.tv/console/apps) hinterlegen. Die Prüfung erfolgt vor dem Speichern. Die Zugangsdaten sind pro Server in der privaten SQLite-Datenbank gespeichert und werden im Formular nicht wieder angezeigt. Bei Entfernung greift, falls vorhanden, der globale VPS-Zugang.

Twitch-Namen per Dashboard oder /twitch hinzufügen. Maximal 100 pro Server. Prüfung standardmäßig jede Minute, einmal je Stream-ID. Bereits laufende Streams werden bei der ersten Abfrage angekündigt.

## Standardwerte für Level

/level zeigt XP und Abstand zum nächsten Level, /top die Top 10. Im gewählten Textkanal veröffentlicht Kurazai zusätzlich ein gestaltetes XP-Ranglisten-Embed mit den ersten drei Plätzen und dem violetten Banner aus `ranking-banner.png`. Es aktualisiert sich alle 30 Minuten. Für eine Nachricht gibt es 10 XP mit 60 Sekunden Pause. Jede Minute erhalten mindestens zwei anwesende Menschen jeweils 5 XP, wenn sie nicht taubgeschaltet sind. AFK-, Zähler- und Startkanal sind ausgenommen. Level n beginnt bei 100 × n² XP. /ping prüft die Verbindung.

## Dashboard

Mit Discord anmelden, gemeinsamen Server wählen, Änderungen unten speichern. Zugriff haben Inhaber und Administratoren. Bei veralteten Einstellungen die Seite neu laden. Die Kanalliste aktualisiert sich innerhalb einer Minute. Das Abschalten eines Moduls löscht keine XP.

- Level und XP regeln Chat- und Talk-XP, Pause, Mindestanwesenheit, Stumm- und Taubschaltung, ausgeschlossene Kanäle, Ranglistengröße und Level-Faktor.
- Der Zähler unterstützt {anzahl} im Namen und ein Intervall von 6 bis 1440 Minuten.
- Neue Räume unterstützen {name}, Personenlimit und eine Löschfrist von 1 bis 600 Sekunden.
- Logs lassen sich für Beitritt, Austritt, Talk-Wechsel, Bearbeiten und Löschen getrennt einschalten.
- Twitch unterstützt {name}, {titel}, {spiel}, {url} und ein Intervall von 1 bis 60 Minuten.
- Jeder der acht Befehle ist getrennt abschaltbar. Deaktivierte Befehle bleiben sichtbar.

## Kurazai Studio

https://kurazai.duckdns.org/studio zeigt den öffentlichen Entwurf. Mit Discord im Dashboard anmelden und Server auswählen, um ein Design anzulegen. Der Bot braucht Kanäle verwalten, Rollen verwalten, Nachrichten senden, Dateien anhängen, Links einbetten, Reaktionen hinzufügen und Nachrichtenverlauf anzeigen. Die Botrolle über alle selbst wählbaren Rollen ziehen.

Der Designer bietet Neon City, Sakura, Nordlicht und Matchday mit je drei Varianten. Eine Bestätigung erzeugt drei neue Kategorien mit je drei Kanälen, drei einfache Rollen und drei bebilderte Nachrichten. Das Servericon und der Banner werden zum Download angeboten. Bestehende Kanäle werden nicht umgebaut. Pro Theme und Server ist eine Anlage vorgesehen. Bei einem Fehler den Status und bereits angelegte Inhalte prüfen, bevor der Vorgang fortgesetzt wird.

Reaktionsrollen direkt unter Settings → Reactionroles konfigurieren. Kanal, Titel, Beschreibung, ein eigenes PNG/JPG-Bild und bis zu fünf Paare aus Rolle und Emoji sind dort verfügbar. Das Embed verwendet die violette Ranglistenstruktur. Beim Speichern kann die Veröffentlichung im gewählten Kanal bestätigt werden. Nur sicher vergebbare Rollen werden angeboten. Bei Entfernen einer Reaktion entfernt der Bot die zugehörige Rolle. Rollen nicht doppelt in verschiedenen Panels nutzen. Ändert sich die Rollenhierarchie oder ist Kurazai offline, können Reaktionen ausfallen.

## Sammelkarten

/daily holt ein Pack ab. Pro Server und Nutzer ist ein Pack am Tag möglich. Um Mitternacht in Berlin wird das nächste freigegeben. Ein erneuter Abruf am gleichen Tag zeigt das gleiche Pack. /album zeigt den Bestand und akzeptiert thema oder nummer. /leaderboard zählt Punkte für unterschiedliche Karten. 10, 25, 60 und 150 Punkte entsprechen den vier Stufen mit Ziehchancen von 55, 28, 13 und 4 Prozent. Themen, Packgröße, Anzahl der Ranglistenplätze und Befehle sind je Server konfigurierbar.

140 Karten in vier Themen. Die Sammlung „Länder & Völker“ enthält 60 Flaggenmotive, darunter Palästina, Tibet, Uiguren / Ostturkestan, Sahrauis / Westsahara und Amazigh sowie Kurdistan, England, Albanien, Kosovo, Türkei und Deutschland. Das Anime-Set enthält 56 Figuren aus Dragon Ball, One Piece, Naruto, Attack on Titan, Sword Art Online, Pokémon und Yu-Gi-Oh!. Die 48 größten souveränen Volkswirtschaften nach IMF-Nominal-BIP-Prognose 2026 sind enthalten. Bei diesen Länderkarten folgen die Seltenheiten dieser Rangfolge: Top 8 Legendär, 9–20 Episch, 21–40 Selten, danach Basis. Motive ohne Eintrag in der Wirtschafts-Rangfolge erhalten wie alle Karten außerhalb der Rangplätze die Basis-Seltenheit. Die Flaggen sind als klare SVG-Illustrationen gestaltet. Die Anime-Figurenbilder stammen aus dem öffentlichen AniList-Katalog; die Quellen-URLs sind in art/sources.json dokumentiert. Bei den Anime-Karten ist je Reihe die Stärke auf vier Seltenheitsstufen abgebildet. Diese Einordnung vergleicht Figuren innerhalb ihrer eigenen Reihe und ist eine redaktionelle Einstufung.

Das Sammelspiel-Menü wird über „Sammelspiel-Menü-Kanal“ in den Sammelspiel-Settings eingerichtet. Dort liegen auch Drop-Optionen und Einstellungen zur Kartenanzeige. Trading wird direkt aus dem Spielmenü geöffnet und benötigt keinen eigenen Zielkanal. Die separate Kartengalerie dient der Vorschau aller Motive. Im Menü führt eine animierte GIF-Kiste zum persönlichen Daily Drop, daneben stehen Sammlung, Kampf und Trading als Hauptbereiche. Die Kartenanzahl pro Pack und der zeitliche Abstand zum nächsten Drop werden im Dashboard eingestellt. Jeder Drop vergibt das Pack und ein 90-Punkte-Rank-up gemeinsam. Im privaten Sammelbuch werden der nächste Drop und die verbleibende Rank-up-Zeit angezeigt. Eine Karte wird über die Auswahl im Sammelbuch gewählt, danach bestätigt der Spieler die Verbesserung und verteilt die 90 Punkte. Beide Duell-Spieler brauchen fünf verschiedene Karten des gewählten Themas. Nach der Deckwahl greifen sie abwechselnd an. Angriff, Verteidigung und verbleibende Lebenspunkte werden im Duell-Embed aktualisiert. Nicht angenommene Herausforderungen und unvollständige Deckauswahlen laufen nach 15 beziehungsweise 30 Minuten ab.

Die Grundwerte jeder Karte sind innerhalb derselben Seltenheit identisch. Basis nutzt 30 Angriff, 100 Leben und 10 Verteidigung. Selten nutzt 40, 120 und 20. Episch nutzt 50, 140 und 30. Legendär nutzt 60, 160 und 40. Ein Rank-up bleibt bis zum nächsten Drop verfügbar. Beim Einsetzen werden genau 90 Punkte frei auf Angriff, Leben und Verteidigung verteilt. Die Verbesserungen gelten nur für die Sammlung des jeweiligen Spielers und Servers. Laufende Duelle behalten die Werte, mit denen das Deck festgelegt wurde.

## Betrieb auf webheaven-vps

Installation unter ~/discord-bot mit eigener Node-24-Laufzeit. systemd-Benutzerdienste starten beim Booten. Nach dem SSH-Login sind folgende Befehle verfügbar.

    systemctl --user status kurazai-web kurazai-bot kurazai-route.timer
    journalctl --user -u kurazai-bot -n 30
    cd ~/discord-bot
    runtime/bin/node --test test.js
    python3 setup.py

setup.py aktualisiert die Zugangsdaten und startet beide Dienste neu. Die Datei .env (Modus 600) und data/kurazai.db samt WAL sind nicht im Archiv. Datenbank regelmäßig mit der SQLite-Backup-Funktion sichern. Die Website lauscht nur lokal auf Port 8786. Der Timer prüft alle 90 Sekunden die eigene Route im lokalen Caddy-Server srv0 und ergänzt sie bei Bedarf. Zum dauerhaften Entfernen zuerst den Timer abschalten, dann die Caddy-Route kurazai-site entfernen. Die bestehende Webheaven-Konfigurationsdatei wurde nicht geändert.

Das Archiv enthält den Anwendungsquellcode und Dienstdateien für diesen VPS. Abhängigkeiten über npm ci --ignore-scripts installieren. Als Arbeitsverzeichnis ~/discord-bot und für die Datenbank ein privates Unterverzeichnis data verwenden. Die Domain und der lokale Port sind auf diese Installation zugeschnitten.
