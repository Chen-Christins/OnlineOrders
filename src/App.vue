<script lang="ts">
import { initDb } from '@/services/db'

export default {
  onLaunch() {
    initDb()
  },
}
</script>

<style lang="scss">
@import './styles/common.scss';
</style>
