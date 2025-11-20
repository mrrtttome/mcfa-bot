/**
 * MCFA-BOT (Single File)
 * Includes:
 * - Upgraded big premium setup embed
 * - Invite-based claim limit (2 invites = 1 account)
 * - Screenshot approval system
 * - Private stock channel updates
 * - Admin command ?givemcfa
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
} = require("discord.js");
const express = require("express");
const app = express();
const PORT = 3000;

app.get("/", (req, res) => res.send("Bot is alive!"));
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));


const TOKEN = process.env.TOKEN;

// CONFIG
const PREFIX = "?";
const PUBLIC_MCFA_CHANNEL = process.env.MCFA_CHANNEL_ID;
const STAFF_PRIVATE_CHANNEL = process.env.STAFF_PRIVATE_CHANNEL_ID;
const PRIVATE_STOCK_CHANNEL = process.env.PRIVATE_STOCK_CHANNEL_ID;
const SCREENSHOT_APPROVAL_CHANNEL = process.env.SCREENSHOT_APPROVAL_CHANNEL_ID;
const APPROVE_ROLE_ID = process.env.APPROVE_ROLE_ID;
const REQUIRED_INVITES = 2;
const MCFA_FILE = path.join(__dirname, "mcfa.json");

// Ensure stock file
if (!fs.existsSync(MCFA_FILE)) {
  fs.writeFileSync(MCFA_FILE, JSON.stringify({ stock: [] }, null, 2));
}

function loadStock() {
  return JSON.parse(fs.readFileSync(MCFA_FILE, "utf8"));
}

function saveStock(data) {
  fs.writeFileSync(MCFA_FILE, JSON.stringify(data, null, 2));
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.Message],
});

client.once("ready", () => {
  console.log(`✅ ${client.user.tag} is online.`);
});

// Count invites
async function getInviteUsesForUser(guild, userId) {
  try {
    const invites = await guild.invites.fetch();
    let total = 0;
    invites.forEach((inv) => {
      if (inv.inviter && inv.inviter.id === userId) total += inv.uses ?? 0;
    });
    return total;
  } catch {
    return 0;
  }
}

// Check all claims from user
function countClaims(userId) {
  const data = loadStock();
  return data.stock.filter((i) => i.takenBy === userId).length;
}

function getMaxClaims(invites) {
  return Math.floor(invites / REQUIRED_INVITES); // 2 invites = 1 account
}

async function logToStaff(content, files = []) {
  try {
    const ch = await client.channels.fetch(STAFF_PRIVATE_CHANNEL);
    await ch.send({ content, files });
  } catch {}
}

async function logToStock(item) {
  try {
    const ch = await client.channels.fetch(PRIVATE_STOCK_CHANNEL);
    if (!item.stockMessageId) {
      const m = await ch.send(
        `email: ${item.email}\npassword: ${item.password}\nstatus: available`
      );
      item.stockMessageId = m.id;
      saveStock(loadStock());
    } else {
      const m = await ch.messages.fetch(item.stockMessageId);
      await m.edit(
        `email: ${item.email}\npassword: ${item.password}\nstatus: ${
          item.takenBy ? `TAKEN by <@${item.takenBy}>` : "available"
        }`
      );
    }
  } catch {}
}

// ========== COMMANDS ==========
client.on("messageCreate", async (msg) => {
  if (msg.author.bot || !msg.guild) return;
  if (!msg.content.startsWith(PREFIX)) return;

  const [cmdRaw, ...rest] = msg.content.slice(PREFIX.length).trim().split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const args = rest.join(" ");

  // ===== HELP =====
  if (cmd === "help") {
    return msg.reply(
      "Commands:\n`?setupmcfa` • `?addmcfa` • `?stock` • `?invites` • `?givemcfa @user`"
    );
  }

  // ===== SETUPMCFA =====
  if (cmd === "setupmcfa") {
    if (!msg.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return msg.reply("❌ Admin only.");

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("🌌 **MCFA Premium Access System**")
      .setDescription(
        "Welcome to the **MCFA Auto-Distribution System**.\n" +
          "Follow steps to claim your MCFA account.\n\n" +
          `### 🔥 Requirements\n> • **${REQUIRED_INVITES} invites = 1 MCFA account**\n` +
          "> • Subscribe & upload screenshot\n\n" +
          "### 📥 Claim Steps\n1. Press **Get MCFA**\n2. Bot will DM you\n3. Upload your YouTube subscription screenshot\n4. Wait for staff approval\n\n" +
          "### 🤖 Bot Handles\n> Invite checking\n> Screenshot verification\n> Stock management\n> Account delivery\n\n" +
          "**Click below to begin!**"
      )
      .setThumbnail(client.user.displayAvatarURL())
      .setFooter({ text: "MCFA Bot • Secure Auto Distribution" })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("get_mcfa")
        .setLabel("🚀 Get MCFA")
        .setStyle(ButtonStyle.Primary)
    );

    const channel = await client.channels.fetch(PUBLIC_MCFA_CHANNEL);
    await channel.send({ embeds: [embed], components: [row] });

    return msg.reply("✅ MCFA embed posted.");
  }

  // ===== ADDMCFA =====
  if (cmd === "addmcfa") {
    if (!msg.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return msg.reply("❌ Admin only.");

    const email = args.match(/email:([^ ]+)/i)?.[1];
    const pass = args.match(/password:([^ ]+)/i)?.[1];
    if (!email || !pass) return msg.reply("❌ Use: `?addmcfa email:xxx password:yyy`");

    const data = loadStock();
    const item = {
      email,
      password: pass,
      available: true,
      takenBy: null,
      stockMessageId: null,
    };
    data.stock.push(item);
    saveStock(data);

    await logToStock(item);
    return msg.reply("✅ Added & posted to stock channel.");
  }

  // ===== STOCK =====
  if (cmd === "stock") {
    const d = loadStock();
    return msg.reply(
      `📦 Total: ${d.stock.length}\nAvailable: ${
        d.stock.filter((i) => !i.takenBy).length
      }`
    );
  }

  // ===== INVITES =====
  if (cmd === "invites") {
    const inv = await getInviteUsesForUser(msg.guild, msg.author.id);
    return msg.reply(`🔢 You have **${inv} invites**`);
  }

  // ===== GIVEMCFA (ADMIN) =====
  if (cmd === "givemcfa") {
    if (!msg.member.permissions.has(PermissionsBitField.Flags.Administrator))
      return msg.reply("❌ Admin only.");
    const userMention = msg.mentions.users.first();
    if (!userMention) return msg.reply("❌ Mention a user to give an account.");

    const data = loadStock();
    const item = data.stock.find((i) => !i.takenBy);
    if (!item) return msg.reply("❌ No available accounts.");

    item.takenBy = userMention.id;
    saveStock(data);
    await logToStock(item);

    try {
      const dm = await userMention.createDM();
      await dm.send(`🎁 **Your MCFA:**\n📧 ${item.email}\n🔑 ${item.password}`);
      return msg.reply(`✅ Sent MCFA to <@${userMention.id}>`);
    } catch {
      return msg.reply("❌ Failed to DM the user.");
    }
  }
});

// ========== BUTTON HANDLER ==========
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isButton() || interaction.customId !== "get_mcfa") return;

  await interaction.deferReply({ ephemeral: true });
  const guild = interaction.guild;
  const user = interaction.user;

  const invites = await getInviteUsesForUser(guild, user.id);
  const claimed = countClaims(user.id);
  const maxAllowed = getMaxClaims(invites);

  // invite requirement
  if (invites < REQUIRED_INVITES)
    return interaction.editReply(`❌ Need **${REQUIRED_INVITES}+ invites**.`);

  // claim limit check
  if (claimed >= maxAllowed)
    return interaction.editReply(
      `❌ You reached your limit.\nInvites: **${invites}** → Max accounts: **${maxAllowed}**`
    );

  // DM user for screenshot
  try {
    const dm = await user.createDM();
    await interaction.editReply("📩 Check your DMs!");

    const prompt = await dm.send(
      "📸 **Upload your YouTube subscription screenshot Link - https://www.youtube.com/@galaxy_lionmc.**\n" +
        "Please wait until staff approves."
    );

    const collector = dm.createMessageCollector({
      filter: (m) => m.author.id === user.id && m.attachments.size > 0,
      time: 15 * 60 * 1000,
      max: 1,
    });

    collector.on("collect", async (msg) => {
      const file = msg.attachments.first();

      // Send to screenshot approval channel
      const approvalChannel = await client.channels.fetch(SCREENSHOT_APPROVAL_CHANNEL);
      const data = loadStock();
      const item = data.stock.find((i) => !i.takenBy);

      if (!item) {
        await dm.send("❌ Out of stock.");
        return;
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`approve_${user.id}_${item.email}`)
          .setLabel("✅ Approve")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`decline_${user.id}_${item.email}`)
          .setLabel("❌ Decline")
          .setStyle(ButtonStyle.Danger)
      );

      await approvalChannel.send({
        content: `<@&${APPROVE_ROLE_ID}> 📸 Screenshot from <@${user.id}>`,
        files: [file.url],
        components: [row],
      });

      await dm.send("⏳ Please wait until staff approves your screenshot.");
    });
  } catch {
    return interaction.editReply("❌ Enable DMs & try again.");
  }
});

// ========== APPROVE / DECLINE HANDLER ==========
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isButton()) return;
  const [action, userId, email] = interaction.customId.split("_");
  const user = await client.users.fetch(userId);
  const data = loadStock();
  const item = data.stock.find((i) => i.email === email);

  if (!item) return interaction.reply({ content: "❌ Item not found.", ephemeral: true });

  if (action === "approve") {
    item.takenBy = user.id;
    saveStock(data);
    await logToStock(item);

    try {
      const dm = await user.createDM();
      await dm.send(`🎁 **Your MCFA:**\n📧 ${item.email}\n🔑 ${item.password}`);
    } catch {}

    await interaction.update({ content: "✅ Approved", components: [] });
  }

  if (action === "decline") {
    const reasonPrompt = await interaction.channel.send(
      `<@${interaction.user.id}> Enter reason for declining <@${user.id}>:`
    );

    const collector = interaction.channel.createMessageCollector({
      filter: (m) => m.author.id === interaction.user.id,
      max: 1,
      time: 5 * 60 * 1000,
    });

    collector.on("collect", async (msg) => {
      try {
        const dm = await user.createDM();
        await dm.send(`❌ Your screenshot was declined.\nReason: ${msg.content}`);
      } catch {}
      await interaction.update({ content: `❌ Declined\nReason: ${msg.content}`, components: [] });
    });
  }
});

client.login(TOKEN);
