; При удалении Interia убирает себя из списка браузеров Windows. При обновлении записи остаются.
; Что записывается, видно в src/main/default-browser.js.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\RegisteredApplications" "Interia"
    DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Interia"
    DeleteRegKey HKCU "Software\Classes\InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.htm\OpenWithProgids" "InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.shtml\OpenWithProgids" "InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.xhtml\OpenWithProgids" "InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "InteriaHTML"
    DeleteRegValue HKCU "Software\Classes\.svg\OpenWithProgids" "InteriaHTML"
  ${endIf}
!macroend
