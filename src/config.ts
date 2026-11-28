export const apiPort = process.env.PORT || 3000;
export const maxTrackedUsersInGuild = 999;
export const maxUsersUpdatedSimultaneously = 15;
export const maxRequestsBeforeSleep = 100;
// Above this number of updated players in a channel, the weekly update sends one recap instead of one embed per player
export const maxIndividualUpdatesPerChannel = 5;
// Twitch extension made for PippiTrack, linked under the daily/weekly recaps and in /help
export const twitchExtensionUrl = 'https://dashboard.twitch.tv/extensions/zqst1nq21s3rw0y29kgrza7zt8jux0';
