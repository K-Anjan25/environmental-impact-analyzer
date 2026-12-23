import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#176B45', dark: '#145C3C', contrastText: '#FFFFFF' },
    secondary: { main: '#52735D', contrastText: '#FFFFFF' },
    warning: { main: '#8B6A22', contrastText: '#FFFFFF' },
    error: { main: '#A33F35', contrastText: '#FFFFFF' },
    success: { main: '#28784D', contrastText: '#FFFFFF' },
    text: { primary: '#17231D', secondary: '#4B5C51' },
    background: { default: '#F5F3EC', paper: '#FFFFFF' },
    divider: '#D7DED7',
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h1: { fontWeight: 750, letterSpacing: '-0.025em' },
    h2: { fontWeight: 700, letterSpacing: '-0.015em' },
    h3: { fontWeight: 650, letterSpacing: '-0.01em' },
    button: { fontWeight: 650, textTransform: 'none' },
  },
  components: {
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 4, minHeight: 44, border: '1px solid #176B45', boxShadow: 'none', fontWeight: 650 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 4, backgroundColor: '#ffffff' },
        notchedOutline: { borderWidth: 1, borderColor: '#AEBBB0' },
      },
    },
  },
});

export default theme;
