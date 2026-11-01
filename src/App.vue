<script lang="ts">
import { initDb } from '@/services/db'
import { ensureCustomerSession } from '@/services/customerAuth'

export default {
  onLaunch() {
    initDb()
    ensureCustomerSession().catch((error) => {
      console.warn('[app] 顾客身份初始化失败', error)
    })
  },
}
</script>

<style lang="scss">
@import './styles/common.scss';
</style>
