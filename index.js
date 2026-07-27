const { createClient } = require('bedrock-protocol');
const Groq = require('groq-sdk');

const CONFIG = {
  host: 'SUNUCU_IP_ADRESIN.aternos.me', // Aternos IP adresin
  port: 19132,
  username: 'Steve',
  offline: true
};

const groq = new Groq({ apiKey: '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' });

let bot;

const botState = {
  health: 20,
  position: { x: 0, y: 0, z: 0 },
  nearbyPlayers: new Set(),
  lastChatMessage: "Henüz bir şey konuşulmadı.",
  timeOfDay: "Gündüz",
  currentAction: "idle",
  targetPlayer: null,
  isThinking: false
};

function connectBot() {
  console.log(`[Otonom AI Cloud] ${CONFIG.host} sunucusuna bağlanılıyor...`);

  bot = createClient({
    host: CONFIG.host,
    port: CONFIG.port,
    username: CONFIG.username,
    offline: CONFIG.offline
  });

  bot.on('join', () => {
    console.log('✅ Steve 7/24 Bulut Sunucu üzerinden oyuna katıldı!');
    startPhysicsLoop();
    startAILoop();
  });

  bot.on('text', (packet) => {
    const message = packet.message;
    const sender = packet.source_name;

    if (sender && sender !== CONFIG.username) {
      botState.lastChatMessage = `${sender}: ${message}`;
    }
  });

  bot.on('set_health', (packet) => {
    botState.health = packet.health;
  });

  bot.on('add_player', (packet) => {
    if (packet.username !== CONFIG.username) {
      botState.nearbyPlayers.add(packet.username);
    }
  });

  bot.on('set_time', (packet) => {
    const time = packet.time;
    botState.timeOfDay = (time > 12000 && time < 23000) ? "Gece (Tehlikeli!)" : "Gündüz";
  });

  bot.on('end', (reason) => {
    console.log(`[Bağlantı Koptu] ${reason}. 10 saniye sonra tekrar giriliyor...`);
    setTimeout(connectBot, 10000);
  });

  bot.on('error', (err) => console.log('[Hata]', err.message));
}

function startAILoop() {
  setInterval(async () => {
    if (!bot || botState.isThinking) return;
    botState.isThinking = true;

    try {
      const playerList = Array.from(botState.nearbyPlayers).join(', ') || "Yakında kimse yok";

      const promptContext = `
      Sen Minecraft'taki Steve'sin. Oyunda canlı bir arkadaş gibi davranıyorsun.
      Sana komut verilmesini bekleme, mevcut durumuna göre kendi iradenle ne yapacağına karar ver.

      ŞU ANKİ DURUMUN:
      - Canın: ${botState.health}/20
      - Zaman: ${botState.timeOfDay}
      - Yakındaki Oyuncular: ${playerList}
      - Duyduğun Son Söz: "${botState.lastChatMessage}"
      - Şu An Yaptığın İş: ${botState.currentAction}

      KURALLAR:
      1. Yanında oyuncu varsa onunla etkileşime geç, peşinden git veya selam ver.
      2. Yalnızsan etrafı gez (wander) veya dinlen (idle).
      3. Canın azsa veya gece ise endişeli tepkiler ver.
      4. SADECE aşağıdaki JSON formatında cevap ver:

      {
        "thought": "İç sesin/neden bu kararı aldığın",
        "chatMessage": "Oyunda söyleyeceğin söz (Yoksa null yap)",
        "action": "follow" | "wander" | "jump" | "idle" | "attack",
        "targetPlayer": "Eğer action 'follow' ise takip edilecek oyuncu adı, yoksa null"
      }
      `;

      const completion = await groq.chat.completions.create({
        messages: [{ role: 'system', content: promptContext }],
        model: 'llama-3.3-70b-versatile',
        response_format: { type: "json_object" }
      });

      const decision = JSON.parse(completion.choices[0].message.content);

      console.log(`🧠 [Steve Zihni]: ${decision.thought}`);

      botState.currentAction = decision.action;
      if (decision.targetPlayer) botState.targetPlayer = decision.targetPlayer;

      if (decision.chatMessage) {
        sendChat(decision.chatMessage);
      }

    } catch (error) {
      console.error('Groq Hatası:', error.message);
    } finally {
      botState.isThinking = false;
    }
  }, 6000);
}

function startPhysicsLoop() {
  setInterval(() => {
    if (!bot) return;

    switch (botState.currentAction) {
      case 'follow':
      case 'wander':
        bot.queue('player_auth_input', {
          pitch: 0, yaw: (Math.random() - 0.5) * 10, position: { x: 0, y: 0, z: 0 },
          move_vector: { x: 0, z: 1.0 }, head_yaw: 0,
          input_data: 1, input_mode: 'touch', play_mode: 'normal', interaction_model: 'touch'
        });
        break;

      case 'jump':
        bot.queue('player_auth_input', {
          pitch: 0, yaw: 0, position: { x: 0, y: 0, z: 0 }, move_vector: { x: 0, z: 0 }, head_yaw: 0,
          input_data: 2, input_mode: 'touch', play_mode: 'normal', interaction_model: 'touch'
        });
        break;

      case 'attack':
        bot.queue('player_auth_input', {
          pitch: 0, yaw: 0, position: { x: 0, y: 0, z: 0 }, move_vector: { x: 0, z: 0.5 }, head_yaw: 0,
          input_data: 4, input_mode: 'touch', play_mode: 'normal', interaction_model: 'touch'
        });
        break;

      case 'idle':
      default:
        bot.queue('player_auth_input', {
          pitch: (Math.random() - 0.5) * 2, yaw: (Math.random() - 0.5) * 2, position: { x: 0, y: 0, z: 0 },
          move_vector: { x: 0, z: 0 }, head_yaw: 0,
          input_data: 0, input_mode: 'touch', play_mode: 'normal', interaction_model: 'touch'
        });
        break;
    }
  }, 150);
}

function sendChat(message) {
  if (!bot) return;
  bot.queue('text', {
    type: 'chat', needs_translation: false, source_name: CONFIG.username,
    xuid: '', platform_chat_id: '', message: message
  });
}

connectBot();

// Steve ölürse otomatik olarak 'Yeniden Doğ' butonuna basar
bot.on('respawn', () => {
  console.log('💀 Steve öldü, otomatik yeniden doğuluyor...');
  bot.queue('player_action', {
    runtime_entity_id: 0,
    action: 'respawn',
    position: { x: 0, y: 0, z: 0 },
    result_position: { x: 0, y: 0, z: 0 },
    face: 0
  });
});

