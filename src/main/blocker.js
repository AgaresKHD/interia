// Компактный список рекламных и следящих доменов. Блокируются только сторонние запросы.
const LIST = new Set(`doubleclick.net googlesyndication.com googleadservices.com google-analytics.com googletagmanager.com googletagservices.com
adservice.google.com app-measurement.com imasdk.googleapis.com connect.facebook.net facebook.net an.yandex.ru mc.yandex.ru mc.yandex.com yandexadexchange.net adfox.ru adfox.yandex.ru
top-fwz1.mail.ru ad.mail.ru rs.mail.ru tns-counter.ru counter.yadro.ru gemius.pl hit.gemius.pl criteo.com criteo.net taboola.com outbrain.com
adnxs.com rubiconproject.com pubmatic.com openx.net casalemedia.com indexww.com smartadserver.com adform.net teads.tv sharethrough.com
triplelift.com 3lift.com bidswitch.net contextweb.com lijit.com sovrn.com gumgum.com yieldmo.com media.net amazon-adsystem.com adsrvr.org
demdex.net omtrdc.net 2o7.net everesttech.net bluekai.com krxd.net exelator.com eyeota.net rlcdn.com agkn.com tapad.com mathtag.com turn.com
scorecardresearch.com quantserve.com quantcount.com chartbeat.com chartbeat.net parsely.com hotjar.com hotjar.io mouseflow.com fullstory.com
crazyegg.com clarity.ms bat.bing.com mixpanel.com amplitude.com segment.io segment.com heapanalytics.com kissmetrics.com newrelic.com nr-data.net
optimizely.com adroll.com perfectaudience.com ads-twitter.com analytics.twitter.com ads.linkedin.com px.ads.linkedin.com snap.licdn.com
analytics.tiktok.com ads.tiktok.com tr.snapchat.com sc-static.net ct.pinterest.com branch.io appsflyer.com adjust.com kochava.com
propellerads.com popads.net popcash.net adsterra.com exoclick.com juicyads.com trafficjunky.net revcontent.com mgid.com adskeeper.com zedo.com
serving-sys.com flashtalking.com moatads.com adsafeprotected.com doubleverify.com iasds01.com id5-sync.com liveintent.com liadm.com permutive.com
onaudience.com ibillboard.com adocean.pl spolecznosci.net wpadnet.net liveinternet.ru rambler.ru/ad between-digital.com buzzoola.com relap.io
luxup.ru marketgid.com directadvert.ru soloway.ru hybrid.ai matomo.cloud statcounter.com histats.com addthis.com sharethis.com`.split(/\s+/).filter((x) => x && !x.includes('/')));

function blocked(host) {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (LIST.has(h)) return true;
  return false;
}
const site = (h) => h.split('.').slice(-2).join('.');
function shouldBlock(url, type, pageUrl) {
  if (type === 'mainFrame' || !/^(https?|wss?):/.test(url)) return false;
  let h, p = '';
  try { h = new URL(url).hostname; } catch { return false; }
  try { p = new URL(pageUrl).hostname; } catch {}
  return blocked(h) && site(h) !== site(p);
}
module.exports = { shouldBlock, blocked, size: LIST.size };
