export default function manifest() {
  return {
    name: "ChipForge",
    short_name: "ChipForge",
    start_url: "/",
    display: "standalone",
    background_color: "#eaece9",
    theme_color: "#a84313",
    icons: [192, 512].map((size) => ({
      src: "/brand/" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
