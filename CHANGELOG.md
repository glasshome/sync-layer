# Changelog

## [0.13.1](https://github.com/glasshome/sync-layer/compare/v0.13.0...v0.13.1) (2026-12-01)


### Bug Fixes

* **deps:** pin widget-contract 0.10.0 ([533d2c4](https://github.com/glasshome/sync-layer/commit/533d2c404a573d3c777fca03a24784cb1fa83755))
* **deps:** pin widget-contract 0.10.0 ([f50ad1f](https://github.com/glasshome/sync-layer/commit/f50ad1f3692d6e45c7e7656f234e88233e9e9de5))

## [0.13.0](https://github.com/glasshome/sync-layer/compare/v0.12.14...v0.13.0) (2026-12-01)


### Features

* entity views carry the registry translation key ([b6338fa](https://github.com/glasshome/sync-layer/commit/b6338fa25e7b993df29770031ea43182d2f6d35e))

## [0.12.14](https://github.com/glasshome/sync-layer/compare/v0.12.13...v0.12.14) (2026-11-29)


### Bug Fixes

* **history:** a tracked history is bounded and plain ([b993e3c](https://github.com/glasshome/sync-layer/commit/b993e3c07f9ad3a41f8c1eed763ef461a588c464))
* **history:** a tracked history is bounded and plain ([0ccc62e](https://github.com/glasshome/sync-layer/commit/0ccc62e506ec8e25bbd3777a7537064a4b52a7b2))

## [0.12.13](https://github.com/glasshome/sync-layer/compare/v0.12.12...v0.12.13) (2026-11-24)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.9.0 ([e3fcf13](https://github.com/glasshome/sync-layer/commit/e3fcf1324192e977515788c2854d3ecb5b529b38))
* **deps:** pin @glasshome/widget-contract 0.9.0 ([3b3a8ef](https://github.com/glasshome/sync-layer/commit/3b3a8ef9d68d648ab08fda45d6e2d5286471e637))

## [0.12.12](https://github.com/glasshome/sync-layer/compare/v0.12.11...v0.12.12) (2026-11-21)


### Bug Fixes

* **connection:** a new link starts with no entity subscription ([dc07230](https://github.com/glasshome/sync-layer/commit/dc07230c2b8af908e141a4f76f1d82dc3d22580c))
* **connection:** an entity subscribe answers only for the link it was made on ([d146e15](https://github.com/glasshome/sync-layer/commit/d146e1549d36abc3b9405ec001c76f91d583d5ec))
* **history:** a point holds the row's attributes, not a copy ([455054d](https://github.com/glasshome/sync-layer/commit/455054d4f85201b85788004cc1713f8a5d6cbe4e))
* **sync:** a config without language, currency or version is not dropped ([6b5f112](https://github.com/glasshome/sync-layer/commit/6b5f11267939de66c545a70bc36e8ddeda4d9d57))
* **sync:** a force_update write is a change, its last_updated reaches the store ([1d37bc4](https://github.com/glasshome/sync-layer/commit/1d37bc4472b15603d9eddf5abf4164df63e8dbb8))
* **sync:** a reconnect delivers only real changes, every message parsed by one decoder ([8aaeaf4](https://github.com/glasshome/sync-layer/commit/8aaeaf4a4b8c02bbc4b3d4ed5bfa2f72a0705759))
* **sync:** a reload removes only entities a running Home Assistant no longer lists ([5233d9c](https://github.com/glasshome/sync-layer/commit/5233d9c06f241acf8ac37c81ea3fc290f6d1353d))
* **sync:** a stored value never changes in place ([6e926a5](https://github.com/glasshome/sync-layer/commit/6e926a5301aaa9cc0a2ca8027a5e05a513ec83a9))
* **sync:** calendars and forecasts subscribe again after a reconnect ([59c5a55](https://github.com/glasshome/sync-layer/commit/59c5a5535929bad70834d1f8fa3815491beb77c6))
* **sync:** one reading per Home Assistant shape, one door into the store ([b8b8124](https://github.com/glasshome/sync-layer/commit/b8b8124aa8607f70fa1a2ba2606fbc823b866b02))
* **sync:** the package's own writer takes one of its own keys ([6a13f30](https://github.com/glasshome/sync-layer/commit/6a13f30e86df69370aae8abb544d8955c09c7b83))

## [0.12.11](https://github.com/glasshome/sync-layer/compare/v0.12.10...v0.12.11) (2026-11-19)


### Performance Improvements

* **demo:** history replay ticks only the devices a call or projection reaches ([4d937c5](https://github.com/glasshome/sync-layer/commit/4d937c568a953f2b94537edb1500bb3147f6221e))

## [0.12.10](https://github.com/glasshome/sync-layer/compare/v0.12.9...v0.12.10) (2026-11-19)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.8.0 ([#37](https://github.com/glasshome/sync-layer/issues/37)) ([ee8b7ce](https://github.com/glasshome/sync-layer/commit/ee8b7ce2c14109f8f4d2d37174cc8fb0c47aead8))

## [0.12.9](https://github.com/glasshome/sync-layer/compare/v0.12.8...v0.12.9) (2026-11-16)


### Performance Improvements

* **entities:** readers of one area or index share one computation ([#35](https://github.com/glasshome/sync-layer/issues/35)) ([32b5312](https://github.com/glasshome/sync-layer/commit/32b5312177ef720bb19521e6c68a7d955ec47442))

## [0.12.8](https://github.com/glasshome/sync-layer/compare/v0.12.7...v0.12.8) (2026-11-05)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.7.0 ([52e6cf2](https://github.com/glasshome/sync-layer/commit/52e6cf21efaf7a5f1a2ca3987c477a2e64f6dc79))
* **deps:** pin @glasshome/widget-contract 0.7.0 ([a1f8e9d](https://github.com/glasshome/sync-layer/commit/a1f8e9de3dbd8822f00253c5a9d416000a3e7b7d))

## [0.12.7](https://github.com/glasshome/sync-layer/compare/v0.12.6...v0.12.7) (2026-11-03)


### Bug Fixes

* **demo:** a light asked for no brightness turns off, as in Home Assistant ([e55b8e3](https://github.com/glasshome/sync-layer/commit/e55b8e33304ea05293d93b1c393a18235b123d56))
* **demo:** a light asked for no brightness turns off, as in Home Assistant ([bb5b7ae](https://github.com/glasshome/sync-layer/commit/bb5b7aec71d7aa3e9e5f957c7af3284ee0229165))
* **deps:** pin @glasshome/widget-contract 0.6.1 ([6e373f3](https://github.com/glasshome/sync-layer/commit/6e373f3b7abdb7a383f6b1fb02388a6d397ea970))

## [0.12.6](https://github.com/glasshome/sync-layer/compare/v0.12.5...v0.12.6) (2026-10-23)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.6.0 ([c78c0ff](https://github.com/glasshome/sync-layer/commit/c78c0fff6974ea2ad6678d04162b9ed26cebf663))

## [0.12.5](https://github.com/glasshome/sync-layer/compare/v0.12.4...v0.12.5) (2026-10-22)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.5.1 ([c2593c0](https://github.com/glasshome/sync-layer/commit/c2593c0348630c861bdd6a9e39b6b0177bbfbc6b))

## [0.12.4](https://github.com/glasshome/sync-layer/compare/v0.12.3...v0.12.4) (2026-10-22)


### Bug Fixes

* **deps:** pin @glasshome/widget-contract 0.5.0 ([8c9472d](https://github.com/glasshome/sync-layer/commit/8c9472df1530e36a231f34ff2367173626e83692))

## [0.12.3](https://github.com/glasshome/sync-layer/compare/v0.12.2...v0.12.3) (2026-10-19)


### Bug Fixes

* **worker:** ping only an open connection ([59e06f5](https://github.com/glasshome/sync-layer/commit/59e06f539b7f5a88ccc1d338ccc851cd0065718a))

## [0.12.2](https://github.com/glasshome/sync-layer/compare/v0.12.1...v0.12.2) (2026-10-18)


### Bug Fixes

* **entities:** entity views for sealed widgets ([5a1e098](https://github.com/glasshome/sync-layer/commit/5a1e0983573836f2637a2f6c117b0610c8284746))
* **entities:** views hand out nested values as store proxies, never raw store objects ([96d060d](https://github.com/glasshome/sync-layer/commit/96d060d35fd49ba4be07ace68c5153524d675883))


### Performance Improvements

* **entities:** views read each entity once and useEntities rebuilds only the view that changed ([bf46887](https://github.com/glasshome/sync-layer/commit/bf46887efaeacc9126250676f55068b6b6eb516e))

## [0.12.1](https://github.com/glasshome/sync-layer/compare/v0.12.0...v0.12.1) (2026-10-14)


### Bug Fixes

* **deps:** widget-contract 0.4.1 ([ad5c5f1](https://github.com/glasshome/sync-layer/commit/ad5c5f1bfbbbf461f292fcdc3827a1940ccde104))

## [0.12.0](https://github.com/glasshome/sync-layer/compare/v0.11.6...v0.12.0) (2026-10-11)


### Features

* **demo:** demo house runs on an injected clock ([347a2c8](https://github.com/glasshome/sync-layer/commit/347a2c8100bbab9bb0ccb16cc00b699d039060d8))


### Bug Fixes

* **deps:** widget-contract 0.4.0, for the clock ([9b43dc8](https://github.com/glasshome/sync-layer/commit/9b43dc8d1649e834fe4ccd90cfbf806283148e3a))
* **worker:** heartbeat clears its ping deadline ([184afb7](https://github.com/glasshome/sync-layer/commit/184afb7ea3dbd12197ad68043217e14408143c44))

## [0.11.6](https://github.com/glasshome/sync-layer/compare/v0.11.5...v0.11.6) (2026-10-04)


### Bug Fixes

* **worker:** refuse target keys the check does not expand and forward the checked call ([#19](https://github.com/glasshome/sync-layer/issues/19)) ([f18263a](https://github.com/glasshome/sync-layer/commit/f18263a18e4a5fb1d6a3b90b80ce543d089ba30c))

## [0.11.5](https://github.com/glasshome/sync-layer/compare/v0.11.4...v0.11.5) (2026-10-04)


### Bug Fixes

* **enforcement:** refuse network schemes only, so provider ids like library:// pass ([#17](https://github.com/glasshome/sync-layer/issues/17)) ([38ef102](https://github.com/glasshome/sync-layer/commit/38ef102df9dd3bc4d25ec5143c5301fbe502c173))

## [0.11.4](https://github.com/glasshome/sync-layer/compare/v0.11.3...v0.11.4) (2026-10-02)


### Bug Fixes

* **demo:** schedule tests advance hours in minute steps ([4746b9b](https://github.com/glasshome/sync-layer/commit/4746b9be9eb073ad2c5930d3a32532a7c2ec97bf))

## [0.11.3](https://github.com/glasshome/sync-layer/compare/v0.11.2...v0.11.3) (2026-10-02)


### Bug Fixes

* **demo:** replay budget test bounds a blowup instead of racing a loaded runner ([1dce484](https://github.com/glasshome/sync-layer/commit/1dce484c85f8009414ba99d78a5082a0b7babc39))

## [0.11.2](https://github.com/glasshome/sync-layer/compare/v0.11.1...v0.11.2) (2026-10-02)


### Bug Fixes

* **worker:** refuse widget service calls that name a network URL ([f712303](https://github.com/glasshome/sync-layer/commit/f7123032292825dc45c6b8660da23090b0ea819c))

## [0.11.1](https://github.com/glasshome/sync-layer/compare/v0.11.0...v0.11.1) (2026-10-02)


### Bug Fixes

* serve HA's local copy of remotely accessible media art ([b27b001](https://github.com/glasshome/sync-layer/commit/b27b0015ef862e7182b794ca3516c78ea3172594))

## [0.11.0](https://github.com/glasshome/sync-layer/compare/v0.10.2...v0.11.0) (2026-09-28)


### Features

* **worker:** carry the socket close code and reason on a disconnect ([0d4ec83](https://github.com/glasshome/sync-layer/commit/0d4ec837f5db796d863c04113eebcf695ac2eeda))

## [0.10.2](https://github.com/glasshome/sync-layer/compare/v0.10.1...v0.10.2) (2026-09-28)


### Performance Improvements

* **demo:** a projection formats each instant once, not once per entity ([00e553b](https://github.com/glasshome/sync-layer/commit/00e553bd939d4aaf93719b51a595a9856136d09c))

## [0.10.1](https://github.com/glasshome/sync-layer/compare/v0.10.0...v0.10.1) (2026-09-27)


### Bug Fixes

* **demo:** service-call fields are read only when they are strings, and the demo passes dash's lint ([a847df0](https://github.com/glasshome/sync-layer/commit/a847df052ca745519befc09e20c4230c451b054c))

## [0.10.0](https://github.com/glasshome/sync-layer/compare/v0.9.1...v0.10.0) (2026-09-27)


### Features

* **demo:** a simulated demo house replaces the static fixtures ([21f5542](https://github.com/glasshome/sync-layer/commit/21f55422a74afafd4c25b8d79130f00954221c9d))

## [0.9.1](https://github.com/glasshome/sync-layer/compare/v0.9.0...v0.9.1) (2026-09-27)


### Bug Fixes

* **deps:** ha-types 0.2.0 ([9e49de5](https://github.com/glasshome/sync-layer/commit/9e49de50a33a1fab230fc4cc5d4b8274a0773674))
* handle the promises the connection and camera code left floating ([00d67bf](https://github.com/glasshome/sync-layer/commit/00d67bf800ec15f34db8b7c03b74876eb0f64635))
* log WebRTC unsubscribe failures, deprecate ConnectionOptions, drop initConnection from docs and errors ([0907ee7](https://github.com/glasshome/sync-layer/commit/0907ee7489dc837c41e77d2e7abe3efce9fd10e2))

## [0.9.0](https://github.com/glasshome/sync-layer/compare/v0.8.2...v0.9.0) (2026-09-27)


### Features

* **demo:** numeric sensors serve a day of history, a gentle curve ending at the current reading ([130637a](https://github.com/glasshome/sync-layer/commit/130637a256aca406f51d3dcd23a79c6a40e9601d))
* **demo:** numeric sensors serve hour and day statistics from their demo curve ([a44c041](https://github.com/glasshome/sync-layer/commit/a44c04185ad235e03f81f401bd5c8efe210fc4a9))
* **demo:** the demo speaker carries an album cover and skips tracks ([afaadb3](https://github.com/glasshome/sync-layer/commit/afaadb348ace5f57907e7ae4eb3b2c41db3d44de))
* **demo:** the demo sun reports whether it is rising and eases through twilight ([49fc1e3](https://github.com/glasshome/sync-layer/commit/49fc1e3ad3d6340ac30ded25419d38f559ae9d03))
* **weather:** forecasts stay live while a widget reads them ([39961bd](https://github.com/glasshome/sync-layer/commit/39961bdd5ebeb5384635bf122d09be33acea0408))


### Bug Fixes

* **demo:** the demo camera streams and shows its still from the dashboard's own origin ([79ca47b](https://github.com/glasshome/sync-layer/commit/79ca47bb202980a0b1081c1cbaf01a6f9e6731fd))
* **deps:** widget-contract 0.3.0 ([0a19261](https://github.com/glasshome/sync-layer/commit/0a19261b9c111dfcb20b3a3a18ffb10e65e27cde))

## [0.8.2](https://github.com/glasshome/sync-layer/compare/v0.8.1...v0.8.2) (2026-09-21)


### Bug Fixes

* **worker:** the host hears a ping timeout and a connecting state ([#2](https://github.com/glasshome/sync-layer/issues/2)) ([93e0064](https://github.com/glasshome/sync-layer/commit/93e0064d1a06c380cbe3dc60610c2a56143c25ef))

## [0.8.1](https://github.com/glasshome/sync-layer/compare/v0.8.0...v0.8.1) (2026-09-03)


### Bug Fixes

* **deps:** widget-contract 0.2.1 ([67edf21](https://github.com/glasshome/sync-layer/commit/67edf217af55298ba16723d4aaa228647e87fa6e))
