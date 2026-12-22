const fields={
 "GetCanvasList": [],
 "GetPersistentData": [
  "realm → String",
  "slotName → String"
 ],
 "SetPersistentData": [
  "realm → String",
  "slotName → String",
  "slotValue → Any"
 ],
 "GetSceneCollectionList": [],
 "SetCurrentSceneCollection": [
  "sceneCollectionName → String"
 ],
 "CreateSceneCollection": [
  "sceneCollectionName → String"
 ],
 "GetProfileList": [],
 "SetCurrentProfile": [
  "profileName → String"
 ],
 "CreateProfile": [
  "profileName → String"
 ],
 "RemoveProfile": [
  "profileName → String"
 ],
 "GetProfileParameter": [
  "parameterCategory → String",
  "parameterName → String"
 ],
 "SetProfileParameter": [
  "parameterCategory → String",
  "parameterName → String",
  "parameterValue → String"
 ],
 "GetVideoSettings": [],
 "SetVideoSettings": [
  "fpsNumerator? → Number",
  "fpsDenominator? → Number",
  "baseWidth? → Number",
  "baseHeight? → Number",
  "outputWidth? → Number",
  "outputHeight? → Number"
 ],
 "GetStreamServiceSettings": [],
 "SetStreamServiceSettings": [
  "streamServiceType → String",
  "streamServiceSettings → Object"
 ],
 "GetRecordDirectory": [],
 "SetRecordDirectory": [
  "recordDirectory → String"
 ],
 "GetSourceFilterKindList": [],
 "GetSourceFilterList": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String"
 ],
 "GetSourceFilterDefaultSettings": [
  "filterKind → String"
 ],
 "CreateSourceFilter": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String",
  "filterKind → String",
  "filterSettings? → Object"
 ],
 "RemoveSourceFilter": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String"
 ],
 "SetSourceFilterName": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String",
  "newFilterName → String"
 ],
 "GetSourceFilter": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String"
 ],
 "SetSourceFilterIndex": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String",
  "filterIndex → Number"
 ],
 "SetSourceFilterSettings": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String",
  "filterSettings → Object",
  "overlay? → Boolean"
 ],
 "SetSourceFilterEnabled": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "filterName → String",
  "filterEnabled → Boolean"
 ],
 "GetVersion": [],
 "GetStats": [],
 "BroadcastCustomEvent": [
  "eventData → Object"
 ],
 "CallVendorRequest": [
  "vendorName → String",
  "requestType → String",
  "requestData? → Object"
 ],
 "GetHotkeyList": [],
 "TriggerHotkeyByName": [
  "hotkeyName → String",
  "contextName? → String"
 ],
 "TriggerHotkeyByKeySequence": [
  "keyId? → String",
  "keyModifiers? → Object",
  "keyModifiers.shift? → Boolean",
  "keyModifiers.control? → Boolean",
  "keyModifiers.alt? → Boolean",
  "keyModifiers.command? → Boolean"
 ],
 "Sleep": [
  "sleepMillis? → Number",
  "sleepFrames? → Number"
 ],
 "GetInputList": [
  "inputKind? → String"
 ],
 "GetInputKindList": [
  "unversioned? → Boolean"
 ],
 "GetSpecialInputs": [],
 "CreateInput": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "inputName → String",
  "inputKind → String",
  "inputSettings? → Object",
  "sceneItemEnabled? → Boolean"
 ],
 "RemoveInput": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputName": [
  "inputName? → String",
  "inputUuid? → String",
  "newInputName → String"
 ],
 "GetInputDefaultSettings": [
  "inputKind → String"
 ],
 "GetInputSettings": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputSettings": [
  "inputName? → String",
  "inputUuid? → String",
  "inputSettings → Object",
  "overlay? → Boolean"
 ],
 "GetInputMute": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputMute": [
  "inputName? → String",
  "inputUuid? → String",
  "inputMuted → Boolean"
 ],
 "ToggleInputMute": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "GetInputVolume": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputVolume": [
  "inputName? → String",
  "inputUuid? → String",
  "inputVolumeMul? → Number",
  "inputVolumeDb? → Number"
 ],
 "GetInputAudioBalance": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputAudioBalance": [
  "inputName? → String",
  "inputUuid? → String",
  "inputAudioBalance → Number"
 ],
 "GetInputAudioSyncOffset": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputAudioSyncOffset": [
  "inputName? → String",
  "inputUuid? → String",
  "inputAudioSyncOffset → Number"
 ],
 "GetInputAudioMonitorType": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputAudioMonitorType": [
  "inputName? → String",
  "inputUuid? → String",
  "monitorType → String"
 ],
 "GetInputAudioMonitorEnabled": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputAudioMonitorEnabled": [
  "inputName? → String",
  "inputUuid? → String",
  "monitorEnabled → Boolean"
 ],
 "GetInputAudioTracks": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputAudioTracks": [
  "inputName? → String",
  "inputUuid? → String",
  "inputAudioTracks → Object"
 ],
 "GetInputDeinterlaceMode": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputDeinterlaceMode": [
  "inputName? → String",
  "inputUuid? → String",
  "inputDeinterlaceMode → String"
 ],
 "GetInputDeinterlaceFieldOrder": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetInputDeinterlaceFieldOrder": [
  "inputName? → String",
  "inputUuid? → String",
  "inputDeinterlaceFieldOrder → String"
 ],
 "GetInputPropertiesListPropertyItems": [
  "inputName? → String",
  "inputUuid? → String",
  "propertyName → String"
 ],
 "PressInputPropertiesButton": [
  "inputName? → String",
  "inputUuid? → String",
  "propertyName → String"
 ],
 "GetMediaInputStatus": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "SetMediaInputCursor": [
  "inputName? → String",
  "inputUuid? → String",
  "mediaCursor → Number"
 ],
 "OffsetMediaInputCursor": [
  "inputName? → String",
  "inputUuid? → String",
  "mediaCursorOffset → Number"
 ],
 "TriggerMediaInputAction": [
  "inputName? → String",
  "inputUuid? → String",
  "mediaAction → String"
 ],
 "GetVirtualCamStatus": [],
 "ToggleVirtualCam": [],
 "StartVirtualCam": [],
 "StopVirtualCam": [],
 "GetReplayBufferStatus": [],
 "ToggleReplayBuffer": [],
 "StartReplayBuffer": [],
 "StopReplayBuffer": [],
 "SaveReplayBuffer": [],
 "GetLastReplayBufferReplay": [],
 "GetOutputList": [],
 "GetOutputStatus": [
  "outputName → String"
 ],
 "ToggleOutput": [
  "outputName → String"
 ],
 "StartOutput": [
  "outputName → String"
 ],
 "StopOutput": [
  "outputName → String"
 ],
 "GetOutputSettings": [
  "outputName → String"
 ],
 "SetOutputSettings": [
  "outputName → String",
  "outputSettings → Object"
 ],
 "GetRecordStatus": [],
 "ToggleRecord": [],
 "StartRecord": [],
 "StopRecord": [],
 "ToggleRecordPause": [],
 "PauseRecord": [],
 "ResumeRecord": [],
 "SplitRecordFile": [],
 "CreateRecordChapter": [
  "chapterName? → String"
 ],
 "GetSceneItemList": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "GetGroupSceneItemList": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "GetSceneItemId": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sourceName → String",
  "searchOffset? → Number"
 ],
 "GetSceneItemSource": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "CreateSceneItem": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "sceneItemEnabled? → Boolean"
 ],
 "RemoveSceneItem": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "DuplicateSceneItem": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "destinationSceneName? → String",
  "destinationSceneUuid? → String"
 ],
 "GetSceneItemTransform": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemTransform": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemTransform → Object"
 ],
 "GetSceneItemEnabled": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemEnabled": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemEnabled → Boolean"
 ],
 "GetSceneItemLocked": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemLocked": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemLocked → Boolean"
 ],
 "GetSceneItemIndex": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemIndex": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemIndex → Number"
 ],
 "GetSceneItemBlendMode": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemBlendMode": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemBlendMode → String"
 ],
 "GetSceneItemBlendMethod": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number"
 ],
 "SetSceneItemBlendMethod": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "sceneItemId → Number",
  "sceneItemBlendMethod → String"
 ],
 "GetSceneList": [
  "canvasUuid? → String"
 ],
 "GetGroupList": [],
 "GetCurrentProgramScene": [],
 "SetCurrentProgramScene": [
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "GetCurrentPreviewScene": [],
 "SetCurrentPreviewScene": [
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "CreateScene": [
  "canvasUuid? → String",
  "sceneName → String"
 ],
 "RemoveScene": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "SetSceneName": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "newSceneName → String"
 ],
 "GetSceneSceneTransitionOverride": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String"
 ],
 "SetSceneSceneTransitionOverride": [
  "canvasUuid? → String",
  "sceneName? → String",
  "sceneUuid? → String",
  "transitionName? → String",
  "transitionDuration? → Number"
 ],
 "GetSourceActive": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String"
 ],
 "GetSourceScreenshot": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "imageFormat → String",
  "imageWidth? → Number",
  "imageHeight? → Number",
  "imageCompressionQuality? → Number"
 ],
 "SaveSourceScreenshot": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "imageFormat → String",
  "imageFilePath → String",
  "imageWidth? → Number",
  "imageHeight? → Number",
  "imageCompressionQuality? → Number"
 ],
 "GetStreamStatus": [],
 "ToggleStream": [],
 "StartStream": [],
 "StopStream": [],
 "SendStreamCaption": [
  "captionText → String"
 ],
 "GetTransitionKindList": [],
 "GetSceneTransitionList": [],
 "GetCurrentSceneTransition": [],
 "SetCurrentSceneTransition": [
  "transitionName → String"
 ],
 "SetCurrentSceneTransitionDuration": [
  "transitionDuration → Number"
 ],
 "SetCurrentSceneTransitionSettings": [
  "transitionSettings → Object",
  "overlay? → Boolean"
 ],
 "GetCurrentSceneTransitionCursor": [],
 "TriggerStudioModeTransition": [],
 "SetTBarPosition": [
  "position → Number",
  "release? → Boolean"
 ],
 "GetStudioModeEnabled": [],
 "SetStudioModeEnabled": [
  "studioModeEnabled → Boolean"
 ],
 "OpenInputPropertiesDialog": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "OpenInputFiltersDialog": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "OpenInputInteractDialog": [
  "inputName? → String",
  "inputUuid? → String"
 ],
 "GetMonitorList": [],
 "OpenVideoMixProjector": [
  "videoMixType → String",
  "monitorIndex? → Number",
  "projectorGeometry? → String"
 ],
 "OpenSourceProjector": [
  "canvasUuid? → String",
  "sourceName? → String",
  "sourceUuid? → String",
  "monitorIndex? → Number",
  "projectorGeometry? → String"
 ]
};
