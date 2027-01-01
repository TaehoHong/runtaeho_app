#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
@interface RCT_EXTERN_MODULE(RNWatchSyncBridge, RCTEventEmitter)
RCT_EXTERN_METHOD(hasWatch:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(traceRunStart:(NSString *)sessionId tapMs:(nonnull NSNumber *)tapMs)
RCT_EXTERN_METHOD(sendRunCommand:(NSDictionary *)command resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(showPhoneRun:(NSDictionary *)snapshot launch:(BOOL)launch resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(setOwnerUserId:(NSString * _Nullable)userId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(setAvatarSheet:(NSString *)ownerUserId pngBase64:(NSString *)pngBase64 resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(getPendingRecords:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(acknowledgeRecord:(NSString *)sessionId source:(NSString *)source ownerUserId:(NSString *)ownerUserId runningRecordId:(NSString *)runningRecordId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
@end
