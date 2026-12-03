import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { GnssFix } from '../../lib/gnss'

export interface GnssMapCallbacks {
  onDragStart(): void
}

export interface GnssMapHandle {
  setFix(fix: GnssFix | null, stale: boolean): void
  setFollowing(following: boolean): void
  resume(): void
  resize(): void
  destroy(): void
}

const FIX_ZOOM = 17
const WORLD_VIEW: L.LatLngExpression = [24, 10]
const FIX_COLOR = '#ff0000'
const NO_FIX_COLOR = '#808080'
const TOOLTIP_OFFSET: L.PointExpression = [0, -10]

export function createGnssMap(container: HTMLElement, callbacks: GnssMapCallbacks): GnssMapHandle {
  const map = L.map(container, { center: WORLD_VIEW, zoom: 2, zoomControl: true, attributionControl: true })
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 贡献者',
    maxZoom: 19,
  }).addTo(map)
  const marker = L.circleMarker(WORLD_VIEW, {
    radius: 8,
    color: '#000000',
    weight: 2,
    fillColor: NO_FIX_COLOR,
    fillOpacity: 1,
  }).addTo(map)
  let following = true
  let lastFix: GnssFix | null = null

  const observer = new ResizeObserver(() => {
    map.invalidateSize()
  })
  observer.observe(container)

  map.on('dragstart', () => {
    callbacks.onDragStart()
  })

  function centerOn(fix: GnssFix): void {
    map.setView([fix.latitude, fix.longitude], FIX_ZOOM, { animate: false })
  }

  return {
    setFix(fix, stale) {
      if (!fix || stale) {
        marker.setStyle({ fillColor: NO_FIX_COLOR })
        marker.unbindTooltip()
        if (fix) {
          lastFix = fix
          marker.setLatLng([fix.latitude, fix.longitude])
          marker.bindTooltip('无定位', { permanent: true, direction: 'top', offset: TOOLTIP_OFFSET })
        } else {
          lastFix = null
        }
        return
      }
      lastFix = fix
      marker.setStyle({ fillColor: FIX_COLOR })
      marker.setLatLng([fix.latitude, fix.longitude])
      marker.bindTooltip(`${fix.latitude.toFixed(6)}, ${fix.longitude.toFixed(6)}`, {
        permanent: true,
        direction: 'top',
        offset: TOOLTIP_OFFSET,
      })
      if (following) {
        centerOn(fix)
      }
    },
    setFollowing(value) {
      following = value
    },
    resume() {
      following = true
      if (lastFix) {
        centerOn(lastFix)
      }
    },
    resize() {
      map.invalidateSize()
    },
    destroy() {
      observer.disconnect()
      map.remove()
    },
  }
}
