const base = require('./app.json');

module.exports = ({ config }) => {
  const expo = { ...base.expo, ...config };
  return {
    ...expo,
    extra: {
      ...expo.extra,
      eas: {
        ...expo.extra?.eas,
        ...((process.env.EXPO_PUBLIC_EAS_PROJECT_ID || expo.extra?.eas?.projectId) ? { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || expo.extra?.eas?.projectId } : {}),
      },
    },
    plugins: [
      ...(expo.plugins || []),
      'expo-secure-store',
      ['expo-notifications', { color: '#25B978', defaultChannel: 'bookinn-updates' }],
    ],
  };
};
