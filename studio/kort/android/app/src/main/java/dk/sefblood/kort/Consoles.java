package dk.sefblood.kort;

/** Made from roms.go and find.go: the consoles, their RetroArch core and their folder in the libretro picture archive. */
final class Consoles {
    static final String[][] ALL = {
        {"nes", "NES", "mesen", "Nintendo - Nintendo Entertainment System"},
        {"snes", "Super Nintendo", "snes9x", "Nintendo - Super Nintendo Entertainment System"},
        {"n64", "Nintendo 64", "mupen64plus_next", "Nintendo - Nintendo 64"},
        {"gb", "Game Boy", "gambatte", "Nintendo - Game Boy"},
        {"gbc", "Game Boy Color", "gambatte", "Nintendo - Game Boy Color"},
        {"gba", "Game Boy Advance", "mgba", "Nintendo - Game Boy Advance"},
        {"nds", "Nintendo DS", "melondsds", "Nintendo - Nintendo DS"},
        {"vb", "Virtual Boy", "mednafen_vb", "Nintendo - Virtual Boy"},
        {"sms", "Master System", "genesis_plus_gx", "Sega - Master System - Mark III"},
        {"md", "Mega Drive", "genesis_plus_gx", "Sega - Mega Drive - Genesis"},
        {"gg", "Game Gear", "genesis_plus_gx", "Sega - Game Gear"},
        {"s32x", "Mega Drive 32X", "picodrive", "Sega - 32X"},
        {"segacd", "Mega-CD", "genesis_plus_gx", "Sega - Mega-CD - Sega CD"},
        {"saturn", "Saturn", "mednafen_saturn", "Sega - Saturn"},
        {"dc", "Dreamcast", "flycast", "Sega - Dreamcast"},
        {"pce", "PC Engine", "mednafen_pce_fast", "NEC - PC Engine - TurboGrafx 16"},
        {"ps1", "PlayStation", "swanstation", "Sony - PlayStation"},
        {"psp", "PSP", "ppsspp", "Sony - PlayStation Portable"},
        {"ngp", "Neo Geo Pocket", "mednafen_ngp", "SNK - Neo Geo Pocket Color"},
        {"ws", "WonderSwan", "mednafen_wswan", "Bandai - WonderSwan Color"},
        {"lynx", "Atari Lynx", "handy", "Atari - Lynx"},
        {"a26", "Atari 2600", "stella", "Atari - 2600"},
        {"a78", "Atari 7800", "prosystem", "Atari - 7800"},
    };

    static String[] of(String id) { for (String[] c : ALL) if (c[0].equals(id)) return c; return null; }
}
