// As fontes ficam em assets/fonts, e não no pacote @expo-google-fonts: o
// Cloudflare Pages não publica nada que esteja numa pasta node_modules, e o
// app abria no site com a fonte padrão do celular.

export const APP_FONTS = {
  RedHatDisplay_700Bold: require('../../assets/fonts/RedHatDisplay_700Bold.ttf'),
  RedHatDisplay_800ExtraBold: require('../../assets/fonts/RedHatDisplay_800ExtraBold.ttf'),
  RedHatDisplay_900Black: require('../../assets/fonts/RedHatDisplay_900Black.ttf'),
  RedHatText_400Regular: require('../../assets/fonts/RedHatText_400Regular.ttf'),
  RedHatText_500Medium: require('../../assets/fonts/RedHatText_500Medium.ttf'),
  RedHatText_600SemiBold: require('../../assets/fonts/RedHatText_600SemiBold.ttf'),
  RedHatText_700Bold: require('../../assets/fonts/RedHatText_700Bold.ttf'),
};

export const STORY_FONTS = {
  InstrumentSerif_400Regular: require('../../assets/fonts/InstrumentSerif_400Regular.ttf'),
  InstrumentSerif_400Regular_Italic: require('../../assets/fonts/InstrumentSerif_400Regular_Italic.ttf'),
  GreatVibes_400Regular: require('../../assets/fonts/GreatVibes_400Regular.ttf'),
};
