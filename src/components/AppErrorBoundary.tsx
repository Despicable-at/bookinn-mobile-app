import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

type Props = { children: React.ReactNode };
type State = { hasError: boolean };

/** A last-resort UI for React render errors; async operations still need local catches. */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (__DEV__) console.error('[BookInn] A screen failed to render:', error, info.componentStack);
  }

  private reset = () => this.setState({ hasError: false });

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.root}>
          <View style={styles.icon}><Text style={styles.iconText}>!</Text></View>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.body}>BookInn could not display this screen. Your account and saved information have not been deleted.</Text>
          <Pressable onPress={this.reset} style={styles.button} accessibilityRole="button">
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  icon: { width: 58, height: 58, borderRadius: 20, backgroundColor: theme.colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  iconText: { color: theme.colors.primaryDark, fontSize: 30, fontWeight: '800' },
  title: { color: theme.colors.ink, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  body: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 9, maxWidth: 300 },
  button: { marginTop: 22, minWidth: 150, height: 46, borderRadius: 13, backgroundColor: theme.colors.primaryDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
