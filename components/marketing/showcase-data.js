"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Heart,
  Home,
  Library,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";

/**
 * Shared real photographic assets generated for the Northbound showcase scenes.
 */
export const SHOWCASE_AVATARS = [
  { name: "Agu Seguí", src: "/showcase/avatar-1.jpg" },
  { name: "Maya Lin", src: "/showcase/avatar-2.jpg" },
  { name: "Alex Harri", src: "/showcase/avatar-3.jpg" },
];

export const VINYL_SUNDAYS_COVER = "/showcase/vinyl-sundays.jpg";

export const SHOWCASE_TRACKS = [
  {
    num: 1,
    title: "Dust on the Needle",
    artist: "The Worn Grooves",
    album: "Sunday Spins",
    duration: "4:12",
    streams: "128,440",
    cover: "/showcase/album-sunday-spins.jpg",
  },
  {
    num: 2,
    title: "Crackle & Hum",
    artist: "Analog Hearts",
    album: "Pressed Memories",
    duration: "3:48",
    streams: "94,210",
    cover: "/showcase/album-pressed-memories.jpg",
  },
  {
    num: 3,
    title: "Breakfast in Mono",
    artist: "Oliver Felt",
    album: "Kitchen Window Light",
    duration: "5:01",
    streams: "212,900",
    cover: "/showcase/album-kitchen-window.jpg",
  },
  {
    num: 4,
    title: "Turntable Daydream",
    artist: "Spinning Room",
    album: "Wax Poetic",
    duration: "4:33",
    streams: "76,120",
    cover: "/showcase/album-wax-poetic.jpg",
  },
  {
    num: 5,
    title: "Linen Sleeves",
    artist: "The Collectors",
    album: "Secondhand Gold",
    duration: "3:56",
    streams: "184,300",
    cover: "/showcase/album-golden-hour.jpg",
  },
  {
    num: 6,
    title: "Worn Edges",
    artist: "Margot & The Spindles",
    album: "Thrift Store Finds",
    duration: "4:22",
    streams: "63,890",
    cover: "/showcase/album-quiet-village.jpg",
  },
  {
    num: 7,
    title: "Static Lullaby",
    artist: "Hiss & Warmth",
    album: "Analog Sundays",
    duration: "6:14",
    streams: "145,020",
    cover: "/showcase/album-late-night.jpg",
  },
  {
    num: 8,
    title: "45 RPM Heart",
    artist: "Vinyl Jones",
    album: "Slow Rotation",
    duration: "3:41",
    streams: "88,710",
    cover: "/showcase/album-bloom.jpg",
  },
  {
    num: 9,
    title: "Faded Label",
    artist: "The Dusty Crates",
    album: "Basement Sessions",
    duration: "4:58",
    streams: "52,410",
    cover: "/showcase/album-pressed-memories.jpg",
  },
  {
    num: 10,
    title: "Last Track Home",
    artist: "Needle Drop",
    album: "Side B Forever",
    duration: "5:27",
    streams: "110,640",
    cover: "/showcase/album-sunday-spins.jpg",
  },
];

export const RECENTLY_PLAYED = [
  { title: "Vinyl Sundays", sub: "Playlist", src: "/showcase/vinyl-sundays.jpg" },
  { title: "Quiet Village", sub: "Elara Cove", src: "/showcase/album-quiet-village.jpg" },
  { title: "Late Night Heat", sub: "Playlist", src: "/showcase/album-late-night.jpg" },
];

export const POPULAR_ARTISTS = [
  { name: "Jack Hatfield", src: "/showcase/avatar-3.jpg" },
  { name: "Zaya Blue", src: "/showcase/avatar-2.jpg" },
  { name: "Elara Cove", src: "/showcase/avatar-1.jpg" },
  { name: "Milo Crane", src: "/showcase/avatar-3.jpg" },
];

export const LIBRARY_PLAYLISTS = [
  { name: "Vinyl Sundays", count: "10 songs", src: "/showcase/vinyl-sundays.jpg" },
  { name: "Late Night Heat", count: "8 songs", src: "/showcase/album-late-night.jpg" },
  { name: "Golden Hour", count: "20 songs", src: "/showcase/album-golden-hour.jpg" },
  { name: "Wildflower Days", count: "15 songs", src: "/showcase/album-bloom.jpg" },
  { name: "Cassette Dreams", count: "9 songs", src: "/showcase/album-kitchen-window.jpg" },
  { name: "Poolside", count: "11 songs", src: "/showcase/album-wax-poetic.jpg" },
];

/**
 * Full-fidelity Northbound Desktop app artboard (1075×649 coordinate base),
 * complete with real album cover photography and collaborator avatar.
 */
export function DesktopPlaylistArtboard({
  visibleTracks = 10,
  trackOffset = 0,
  playingIndex = 0,
}) {
  const rows = SHOWCASE_TRACKS.slice(trackOffset, trackOffset + visibleTracks);
  const current = SHOWCASE_TRACKS[playingIndex] || SHOWCASE_TRACKS[0];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#12161F] text-[#E8EAED] select-none">
      {/* App top navbar */}
      <div className="flex h-[46px] shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] bg-[#12161F] px-5">
        <div className="flex shrink-0 items-center gap-4">
          <div className="flex items-center gap-1.5">
            <Headphones className="h-3.5 w-3.5 text-[#E8EAED]" />
            <span className="text-[14px] font-semibold tracking-[-0.02em] text-[#F1F3F5]">
              Northbound
            </span>
          </div>
          <div className="flex items-center gap-1">
            <div className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#1F2533] text-[#9AA2B1]">
              <ChevronLeft className="h-3.5 w-3.5" />
            </div>
            <div className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#1F2533] text-[#9AA2B1]">
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </div>
        </div>

        <div className="flex h-[28px] w-[46%] items-center gap-2 rounded-[6px] border border-white/[0.07] bg-[#1A202C] px-2.5">
          <Search className="h-3 w-3 shrink-0 text-[#7D8596]" />
          <span className="truncate text-[10.5px] text-[#7D8596]">
            Search tracks, artists, albums...
          </span>
        </div>

        <img
          src={SHOWCASE_AVATARS[0].src}
          alt={SHOWCASE_AVATARS[0].name}
          className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-white/15"
        />
      </div>

      {/* Main split body */}
      <div className="flex min-h-0 flex-1 gap-5 bg-[#171C27] p-5">
        {/* Left album hero */}
        <div className="flex w-[32%] shrink-0 flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[9.5px] text-[#9CA3B2]">
              <div className="flex items-center gap-2">
                <span>Agu Seguí</span>
                <span>10 tracks · 46 min</span>
              </div>
              <MoreHorizontal className="h-3.5 w-3.5 text-[#7D8596]" />
            </div>
            <div className="text-[28px] leading-[1.02] font-semibold tracking-[-0.02em] text-[#F6F7F9]">
              Vinyl Sundays
            </div>
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="text-[10px] leading-[1.45] text-[#9CA3B2]">
                Warm, nostalgic, lo-fi, analog warmth, lazy weekend mornings.
                Special for Sundays.
              </p>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#92B4FF] text-[#111520]">
                <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
              </div>
            </div>
          </div>

          <div className="aspect-square w-full overflow-hidden rounded-[2px] bg-[#232938] ring-1 ring-white/10">
            <img
              src={VINYL_SUNDAYS_COVER}
              alt="Vinyl Sundays cover art"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Right tracklist table */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="grid grid-cols-[20px_1fr_32%_40px_18px] items-center gap-2 border-b border-white/[0.06] px-2 pb-1.5 text-[9px] tracking-[0.06em] text-[#7D8596] uppercase">
            <span className="text-center">#</span>
            <span>Song</span>
            <span>Album</span>
            <span>Time</span>
            <span />
          </div>

          <div className="flex flex-col divide-y divide-white/[0.03]">
            {rows.map((track, idx) => {
              const isPlaying = trackOffset + idx === playingIndex;
              return (
                <div
                  key={track.num}
                  className={`grid grid-cols-[20px_1fr_32%_40px_18px] items-center gap-2 rounded-[4px] px-2 py-[5px] ${
                    isPlaying ? "bg-white/[0.05]" : ""
                  }`}
                >
                  <span className="text-center font-mono text-[10px] text-[#9CA3B2] tabular-nums">
                    {track.num}
                  </span>
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={track.cover}
                      alt={track.album}
                      className="h-[26px] w-[26px] shrink-0 rounded-[3px] object-cover ring-1 ring-white/10"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[10.5px] font-medium text-[#E8EAED]">
                        {track.title}
                      </div>
                      <div className="truncate text-[9.5px] text-[#8F96A6]">
                        {track.artist}
                      </div>
                    </div>
                  </div>
                  <div className="truncate text-[10px] text-[#8F96A6]">
                    {track.album}
                  </div>
                  <div className="font-mono text-[10px] text-[#8F96A6] tabular-nums">
                    {track.duration}
                  </div>
                  <MoreHorizontal className="h-3 w-3 text-[#6E7687]" />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom transport bar */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-t border-white/[0.06] bg-[#12161F] px-5">
        <div className="flex w-[180px] items-center gap-2.5">
          <img
            src={current.cover}
            alt={current.album}
            className="h-[30px] w-[30px] shrink-0 rounded-[3px] object-cover ring-1 ring-white/10"
          />
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-[#E8EAED]">
              {current.title}
            </div>
            <div className="truncate text-[9.5px] text-[#8F96A6]">
              {current.artist}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[#8F96A6]">
          <Shuffle className="h-3.5 w-3.5" />
          <SkipBack className="h-3.5 w-3.5" />
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-[#F1F3F5]">
            <Pause className="h-3 w-3" />
          </div>
          <SkipForward className="h-3.5 w-3.5" />
          <Repeat className="h-3.5 w-3.5" />
        </div>

        <div className="flex items-center gap-2.5">
          <Volume2 className="h-3.5 w-3.5 text-[#7D8596]" />
          <div className="relative h-1 w-20 rounded-full bg-[#2B3344]">
            <div className="h-1 w-14 rounded-full bg-[#9CA3B2]" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Shared 3-screen mobile artboard set (`Mobile / Home`, `Mobile / Playlist`, `Mobile / Library`)
 * with real album artwork, artist headshots, and optional Anchor selection chrome.
 */
export function MobileScreensArtboard({
  activeIndex = 1,
  showSelection = true,
  cardWidth = 195,
}) {
  const cardHeight = Math.round((cardWidth / 390) * 844);
  const scale = cardWidth / 390;

  const titles = ["Mobile / Home", "Mobile / Playlist", "Mobile / Library"];

  return (
    <div className="flex items-start justify-center gap-5 sm:gap-7">
      {[0, 1, 2].map((idx) => {
        const isActive = showSelection && activeIndex === idx;
        return (
          <div key={titles[idx]} className="relative flex flex-col">
            <div className="mb-1.5 flex items-center justify-between px-0.5 font-mono text-[10px]">
              <span className={isActive ? "text-[#4C8EEF]" : "text-[#7A7E87]"}>
                {titles[idx]}
              </span>
              <span className={isActive ? "text-[#4C8EEF]" : "text-[#5C6069]"}>
                390×844
              </span>
            </div>

            <div
              className={`relative overflow-hidden rounded-[8px] shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition-shadow duration-300 ${
                isActive
                  ? "ring-1 ring-[#4C8EEF]"
                  : "ring-1 ring-white/[0.08]"
              }`}
              style={{ width: cardWidth, height: cardHeight }}
            >
              <div
                style={{
                  width: 390,
                  height: 844,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
                className="relative flex flex-col overflow-hidden bg-[#12161F] text-[#E8EAED] select-none"
              >
                {/* Status bar */}
                <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-4">
                  <span className="text-[16px] font-semibold">9:41</span>
                  <div className="flex items-center gap-1.5 text-[12px] text-[#E8EAED]">
                    <span className="inline-block h-2.5 w-3.5 rounded-[2px] border border-white/60" />
                    <span className="inline-block h-2.5 w-5 rounded-[3px] bg-white/85" />
                  </div>
                </div>

                {idx === 0 && (
                  <>
                    <div className="flex items-center justify-between px-5 pt-1 pb-4">
                      <div className="flex items-center gap-1.5">
                        <Headphones className="h-4 w-4 text-[#F1F3F5]" />
                        <span className="text-[18px] font-semibold tracking-[-0.02em]">
                          Northbound
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Search className="h-5 w-5 text-[#E8EAED]" />
                        <img
                          src="/showcase/avatar-1.jpg"
                          alt="User avatar"
                          className="h-6 w-6 rounded-full object-cover"
                        />
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-[18px] font-semibold">
                          Recently played
                        </span>
                        <span className="text-[12px] text-[#9CA3B2]">
                          See all
                        </span>
                      </div>
                      <div className="flex gap-3 overflow-hidden">
                        {RECENTLY_PLAYED.map((item) => (
                          <div key={item.title} className="w-[116px] shrink-0">
                            <img
                              src={item.src}
                              alt={item.title}
                              className="h-[116px] w-[116px] rounded-[8px] object-cover"
                            />
                            <div className="mt-1.5 truncate text-[12px] font-medium">
                              {item.title}
                            </div>
                            <div className="truncate text-[11px] text-[#8F96A6]">
                              {item.sub}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-[18px] font-semibold">
                          Popular artists
                        </span>
                        <span className="text-[12px] text-[#9CA3B2]">
                          See all
                        </span>
                      </div>
                      <div className="flex gap-5 overflow-hidden">
                        {POPULAR_ARTISTS.map((artist) => (
                          <div
                            key={artist.name}
                            className="flex w-[80px] shrink-0 flex-col items-center gap-2"
                          >
                            <img
                              src={artist.src}
                              alt={artist.name}
                              className="h-[80px] w-[80px] rounded-full object-cover"
                            />
                            <span className="truncate text-center text-[12px] font-medium">
                              {artist.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="px-5">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-[18px] font-semibold">Albums</span>
                        <span className="text-[12px] text-[#9CA3B2]">
                          See all
                        </span>
                      </div>
                      <div className="flex gap-3 overflow-hidden">
                        {[
                          {
                            title: "Bloom",
                            artist: "Jack Hatfield",
                            src: "/showcase/album-bloom.jpg",
                          },
                          {
                            title: "Golden Hour",
                            artist: "Zaya Blue",
                            src: "/showcase/album-golden-hour.jpg",
                          },
                          {
                            title: "Wax Poetic",
                            artist: "Spinning Room",
                            src: "/showcase/album-wax-poetic.jpg",
                          },
                        ].map((album) => (
                          <div key={album.title} className="w-[116px] shrink-0">
                            <img
                              src={album.src}
                              alt={album.title}
                              className="h-[116px] w-[116px] rounded-[8px] object-cover"
                            />
                            <div className="mt-1.5 truncate text-[12px] font-medium">
                              {album.title}
                            </div>
                            <div className="truncate text-[11px] text-[#8F96A6]">
                              {album.artist}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {idx === 1 && (
                  <>
                    <div className="flex items-center justify-between px-5 pt-1 pb-3">
                      <ChevronLeft className="h-5 w-5 text-[#E8EAED]" />
                      <MoreHorizontal className="h-5 w-5 text-[#E8EAED]" />
                    </div>

                    <div className="flex flex-col items-center px-5 pb-5">
                      <img
                        src={VINYL_SUNDAYS_COVER}
                        alt="Vinyl Sundays"
                        className="h-[268px] w-[268px] rounded-[2px] object-cover ring-1 ring-white/10"
                      />
                      <div className="mt-4 text-[26px] font-semibold tracking-[-0.02em] text-[#F6F7F9]">
                        Vinyl Sundays
                      </div>
                      <div className="mt-1 text-[12px] text-[#9CA3B2]">
                        by Agu Seguí · 10 tracks · 46 min
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-5 pb-5">
                      <div className="flex items-center gap-5 text-[#9CA3B2]">
                        <Heart className="h-6 w-6" />
                        <Download className="h-6 w-6" />
                        <MoreHorizontal className="h-6 w-6" />
                      </div>
                      <div className="flex items-center gap-3">
                        <Shuffle className="h-5 w-5 text-[#9CA3B2]" />
                        <div className="flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#92B4FF] text-[#111520]">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col px-4">
                      {SHOWCASE_TRACKS.slice(0, 5).map((t, i) => (
                        <div
                          key={t.num}
                          className="flex items-center gap-3 border-b border-white/[0.06] py-2.5"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[6px]">
                            <img
                              src={t.cover}
                              alt={t.title}
                              className="h-full w-full object-cover"
                            />
                            {i === 0 && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                                <Play className="h-3.5 w-3.5 fill-white text-white" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-medium">
                              {t.title}
                            </div>
                            <div className="truncate text-[12px] text-[#8F96A6]">
                              {t.artist}
                            </div>
                          </div>
                          <span className="font-mono text-[12px] text-[#8F96A6] tabular-nums">
                            {t.duration}
                          </span>
                          <MoreHorizontal className="h-4 w-4 text-[#6E7687]" />
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {idx === 2 && (
                  <>
                    <div className="flex items-center justify-between px-5 pt-1 pb-3">
                      <span className="text-[22px] font-semibold tracking-[-0.02em]">
                        Library
                      </span>
                      <div className="flex items-center gap-4">
                        <Search className="h-5 w-5 text-[#E8EAED]" />
                        <Plus className="h-5 w-5 text-[#E8EAED]" />
                      </div>
                    </div>

                    <div className="flex gap-2 px-5 pb-4">
                      {["Playlists", "Albums", "Artists", "Downloads"].map(
                        (pill, pillIdx) => (
                          <span
                            key={pill}
                            className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium ${
                              pillIdx === 0
                                ? "bg-[#A9B2C3] text-[#171C27]"
                                : "bg-[#232A39] text-[#E8EAED]"
                            }`}
                          >
                            {pill}
                          </span>
                        ),
                      )}
                    </div>

                    <div className="flex flex-col px-4">
                      {LIBRARY_PLAYLISTS.map((pl) => (
                        <div
                          key={pl.name}
                          className="flex items-center gap-3 border-b border-white/[0.06] py-2.5"
                        >
                          <img
                            src={pl.src}
                            alt={pl.name}
                            className="h-16 w-16 shrink-0 rounded-[6px] object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-medium">
                              {pl.name}
                            </div>
                            <div className="truncate text-[12px] text-[#8F96A6]">
                              Playlist · {pl.count}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[#6E7687]" />
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Bottom now playing + iOS tabs */}
                <div className="mt-auto flex flex-col bg-[#161B26]">
                  <div className="flex items-center gap-3 border-t border-white/[0.07] px-4 py-2.5">
                    <img
                      src="/showcase/album-bloom.jpg"
                      alt="Harbour Lights"
                      className="h-11 w-11 shrink-0 rounded-[6px] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium">
                        Harbour Lights
                      </div>
                      <div className="truncate text-[11px] text-[#8F96A6]">
                        Jack Hatfield
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-[#9CA3B2]">
                      <Pause className="h-5 w-5 text-[#F1F3F5]" />
                      <SkipForward className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="flex items-center justify-around pt-3 pb-6 text-[#8F96A6]">
                    <div
                      className={`flex flex-col items-center gap-1 ${
                        idx === 0 ? "text-[#F1F3F5]" : ""
                      }`}
                    >
                      <Home className="h-5 w-5" />
                      <span className="text-[10px]">Home</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Search className="h-5 w-5" />
                      <span className="text-[10px]">Search</span>
                    </div>
                    <div
                      className={`flex flex-col items-center gap-1 ${
                        idx === 2 ? "text-[#F1F3F5]" : ""
                      }`}
                    >
                      <Library className="h-5 w-5" />
                      <span className="text-[10px]">Library</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
