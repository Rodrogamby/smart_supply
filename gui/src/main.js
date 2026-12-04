import './style.css'
import mqtt from 'mqtt'

// Shortcut for finding an HTML element by its id
const $ = (id) => document.getElementById(id)

// Holds the current MQTT client 
let client = null

const ch1History = []
const ch2History = []
const max_readings = 60


// auto: true fits the Y axis to received readings
// auto: false to use the fixed min max values
const graphLimits = {
  ch1: {
    voltage: { min: 0, max: 150, auto: true },
    current: { min: 0, max: 12, auto: true },
    power: { min: 0, max: 1500, auto: true },
  },
  ch2: {
    voltage: { min: 0, max: 35, auto: true },
    current: { min: 0, max: 4, auto: true },
    power: { min: 0, max: 100, auto: true },
  },
}

function drawChannelHistory(channel) {
  const history = channel === 'ch1' ? ch1History : ch2History
  for (const [name, field, unit] of [
    ['voltage', 'vrms', 'V'], ['current', 'irms', 'A'], ['power', 'p', 'W'],
  ]) {
    const limits = graphLimits[channel][name]
    let { min, max } = limits
    if (limits.auto && history.length) {
      const values = history.map(sample => sample[field])
      min = Math.min(...values)
      max = Math.max(...values)
      const padding = (max - min) * 0.1 || Math.max(Math.abs(max) * 0.1, 0.01)
      min -= padding
      max += padding
    }
    drawhistory(`${channel}-${name}-chart`, field, unit, min, max, history)
  }
}

function drawhistory(canvasid, field, unit, min, max, history = []) {
  const canvas = $(canvasid)
  if (!canvas) return
  if (!(Number.isFinite(min) && Number.isFinite(max) && max > min)) {
    console.error('Invalid graph limits:', canvasid, min, max)
    return
  }
  const ctx = canvas.getContext('2d')
  const left = 64
  const right = canvas.width -16
  const top = 20
  const bottom = canvas.height - 30

  ctx.clearRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = '#456078'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(left, bottom)
  ctx.lineTo(right, bottom)
  ctx. stroke()

  ctx.fillStyle = '#9cadbf'
  ctx.font = '12px sans-serif'

  ctx.textAlign = 'right'
  ctx.fillText(`${max.toFixed(2)} ${unit}`, left - 6, top + 4)
  ctx.fillText(`${min.toFixed(2)} ${unit}`, left - 6, bottom)

  ctx.textAlign = 'left'
  ctx.fillText('0 s', left, bottom + 18)

  if (history.length === 0) return

  const firstTime = history[0].time
  const lastTime = history[history.length - 1].time
  const duration = lastTime - firstTime

  ctx.textAlign = 'right'
  ctx.fillText(`${(duration / 1000).toFixed(1)} s`, right, bottom + 18)

  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, right - left, bottom - top)
  ctx.clip()
  ctx.strokeStyle = '#60d5b4'
  ctx.fillStyle = '#60d5b4'
  ctx.lineWidth = 2
  ctx.beginPath()

  history.forEach((sample, index) => {
    const x = duration
      ? left + (sample.time - firstTime) / duration * (right - left)
      : (left + right) / 2
    const y = bottom - (sample[field] - min) / (max - min) * (bottom - top)

    if (history.length === 1) {
      ctx.arc(x, y, 3, 0, 2 * Math.PI)
      ctx.fill()
    } else if (index === 0) {
      ctx.moveTo(x, y)
    } else {
      ctx.lineTo(x, y)
    }
  })

  if (history.length > 1) ctx.stroke()
  ctx.restore()
  
}

function drawPowerTriangle(p, q, channel = 'ch1') {
  const suffix = channel === 'ch2' ? '-ch2' : ''
  const name = channel === 'ch2' ? 'Channel 2' : 'Channel 1'
  const triangleEl = (id) => $(`${id}${suffix}`)

  const vectors = triangleEl('triangle-vectors')
  const note = triangleEl('triangle-note')

  if (!vectors || !note) {
    console.error('Missing triangle HTML IDs for', channel)
    return
  }

  if (!Number.isFinite(p) || !Number.isFinite(q)) {
    vectors.setAttribute('visibility', 'hidden')
    note.textContent = 'Cannot plot this reading.'
    return
  }

  const x0 = 45
  const y0 = 150
  const magnitude = Math.max(Math.abs(p), Math.abs(q))
  const scale = magnitude === 0 ? 1 : Math.min(
    p === 0 ? Infinity : 330 / Math.abs(p),
    q === 0 ? Infinity : 110 / Math.abs(q)
  )

  const svg = triangleEl('triangle')
  const axes = svg.querySelectorAll('.triangle-axis')
  if (axes.length >= 2) {
    axes[0].setAttribute('x1', 45)
    axes[0].setAttribute('x2', 410)
    axes[1].setAttribute('x1', x0)
    axes[1].setAttribute('x2', x0)
  }
  const qAxisLabel = [...svg.querySelectorAll('.axis-label')]
    .find(label => label.textContent.includes('Q'))
  if (qAxisLabel) qAxisLabel.setAttribute('x', 10)

  const x = x0 + p * scale
  const y = y0 - q * scale // In SVG, positive y points down

  function setLine(id, x1, y1, x2, y2) {
    const line = triangleEl(id)
    line.setAttribute('x1', x1)
    line.setAttribute('y1', y1)
    line.setAttribute('x2', x2)
    line.setAttribute('y2', y2)
  }

  setLine('p-vector', x0, y0, x, y0)
  setLine('q-vector', x, y0, x, y)
  setLine('s-vector', x0, y0, x, y)

  function setLabel(id, labelX, labelY, visible) {
    const label = triangleEl(id)
    label.setAttribute('x', labelX)
    label.setAttribute('y', labelY)
    label.setAttribute('visibility', visible ? 'visible' : 'hidden')
  }

  setLabel('p-label', (x0 + x) / 2, y0 + 16, p !== 0)
  setLabel('q-label', x + 8, (y0 + y) / 2, q !== 0)  
  setLabel('s-label', (x0 + x) / 2, (y0 + y) / 2 - 8, q !== 0)

  vectors.setAttribute('visibility', 'visible')
  triangleEl('triangle-title').textContent = `${name} power triangle`
  note.textContent = q === 0
    ? `${name} · Q = 0 var`
    : `${name} · Live measurements`
}


// Add a message at the top of the Event Log
function log(message) {
  const item = document.createElement('li')
  item.textContent = message
  $('event-log').prepend(item)
}

function setStatus(message, type) {
  const badge = $('broker-status')
  badge.textContent = message
  badge.className = `badge ${type}`
  $('notice').textContent = message
}

// Read the connection form and start the MQTT connection

//  waveform: [voltageSamples, currentSamples].
const waveformPeriodUs = 125

function drawWaveform(canvasId, samples = null, unit = 'V', periodUs = waveformPeriodUs) {
  const canvas = $(canvasId)
  if (!canvas) return false
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const valid = Array.isArray(samples) && samples.length >= 2 &&
    samples.length <= 10000 && samples.every(Number.isFinite) &&
    Number.isFinite(periodUs) && periodUs > 0
  const left = 72, right = canvas.width - 16, top = 20, bottom = canvas.height - 32
  const center = (top + bottom) / 2
  const peak = valid ? samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) : 0
  const limit = peak ? peak * 1.1 : 1
  ctx.font = '11px sans-serif'
  ctx.fillStyle = '#9cadbf'
  ctx.strokeStyle = '#456078'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(left, top); ctx.lineTo(left, bottom); ctx.lineTo(right, bottom)
  ctx.stroke()
  ctx.strokeStyle = '#2a3b51'
  ctx.beginPath(); ctx.moveTo(left, center); ctx.lineTo(right, center); ctx.stroke()
  ctx.textAlign = 'right'
  for (const [value, y] of [[limit, top + 4], [0, center + 4], [-limit, bottom]]) {
    ctx.fillText(value.toFixed(2) + ' ' + unit, left - 6, y)
  }
  ctx.textAlign = 'left'
  ctx.fillText('0 ms', left, bottom + 20)
  if (!valid) {
    ctx.textAlign = 'center'
    return false
  }
  ctx.textAlign = 'right'
  ctx.fillText(((samples.length - 1) * periodUs / 1000).toFixed(2) + ' ms', right, bottom + 20)
  ctx.save()
  ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip()
  ctx.strokeStyle = unit === 'V' ? '#60d5b4' : '#ffca80'
  ctx.lineWidth = 2
  ctx.beginPath()
  samples.forEach((value, index) => {
    const x = left + index / (samples.length - 1) * (right - left)
    const y = center - value / limit * (bottom - top) / 2
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.stroke()
  ctx.restore()
  return true
}

function updateWaveforms(channel, waveform) {
  const validPair = Array.isArray(waveform) && waveform.length === 2 &&
    waveform.every(a => Array.isArray(a) && a.length >= 2 && a.length <= 10000 && a.every(Number.isFinite)) &&
    waveform[0].length === waveform[1].length
  drawWaveform(channel + '-voltage_waveform-chart', validPair ? waveform[0] : null, 'V')
  drawWaveform(channel + '-current_waveform-chart', validPair ? waveform[1] : null, 'A')
  const status = $(channel + '-waveform-status')

}

function connect() {
  const url = $('broker-url').value.trim()
  const username = $('mqtt-user').value.trim()
  const password = $('mqtt-password').value

  // Stop here if any required field is empty
  if (!url || !username || !password) {
    $('notice').textContent = 'Enter the broker URL, username and password.'
    return
  }

  try {
    client = mqtt.connect(url, {
      username,
      password,
      reconnectPeriod: 0,    // Reconnect manually using the Connect button
      connectTimeout: 10000, // Wait up to 10 seconds for a connection
    })
  } catch (error) {
    // Handle errors thrown while creating the client
    setStatus(`MQTT error: ${error.message}`, 'bad')
    return
  }

  // Prevent a second connection attempt while this one is in progress
  $('connect-btn').disabled = true
  $('disconnect-btn').disabled = false
  setStatus('Connecting…', 'neutral')

  // This runs once the broker accepts the MQTT connection
  client.on('connect', () => {
    setStatus('Broker connected', 'good')
    log('Connected to MQTT')

    //enable relay buttons
    document.querySelectorAll('.channel-command').forEach(button => {
      button.disabled = false
    });

    client.subscribe(['telemetry/ch1', 'telemetry/ch2', 'state/ch1', 'state/ch2'],(error, granted) => {
      if (error || !granted?.length || granted.some(item => item.qos >= 128)) {
        console.error('Subscription failed:', error || granted)
        return
      }
      console.log('Listening to telemetry')
    })
  })

  client.on('message', (topic, message) => {
    // Update the indicator using the state reported by the ESP
    if (topic === 'state/ch1' || topic === 'state/ch2') {
      const channel = topic.split('/')[1]
      const state = message.toString()

      if (state !== '1' && state !== '0') return

      const enabled = state === '1'
      const badge = $(`${channel}-state`)

      badge.textContent = enabled ? 'On' : 'Off'
      badge.className = `badge ${enabled ? 'good' : 'neutral'}`

      log(`${channel.toUpperCase()} reported ${enabled ? 'ON' : 'OFF'}`)
      return
    }

    let channel
    if (topic === 'telemetry/ch1') channel = 'ch1'
    else if (topic ==='telemetry/ch2') channel = 'ch2'
    else return

    try {
      const readings = JSON.parse(message.toString())
      updateWaveforms(channel, readings.waveform)
      const { vrms, irms, p, q, s, pf, freq } = readings
      function show(id, value) {
          const element = $(id)
          if (element) {
            element.textContent = Number.isFinite(value) ? value.toFixed(2) : '—'
          }
        }
      show(`${channel}-voltage`, vrms)
      show(`${channel}-current`, irms)
      show(`${channel}-power`, p)
      show(`${channel}-frequency`, freq)

      show(`p_${channel}`, p)
      show(`q_${channel}`, q)
      show(`s_${channel}`, s)
      show(`pf_${channel}`, pf)

      console.log(`${channel.toUpperCase()} readings:`, readings)

      const history = channel === 'ch1' ? ch1History : ch2History

      if ([vrms, irms, p].every(Number.isFinite)) {
        history.push({ time: Date.now(), vrms, irms, p, f: freq })
        if (history.length > max_readings) history.shift()

        drawChannelHistory(channel)
      }

      drawPowerTriangle(p, q, channel)

    }catch (error){
      console.error('Invalid telemetry:', error)
    }
  })

  // Show errors reported by the MQTT client
  client.on('error', (error) => {
    setStatus(`MQTT error: ${error.message}`, 'bad')
    log(`MQTT error: ${error.message}`)
  })

  // When the connection closes, reset the buttons for another attempt
  client.on('close', () => {
    testingChannels.forEach(channel => stopTesting(channel, false))
    for (const channel of ['ch1', 'ch2']) {
      updateWaveforms(channel, null)
    }
    client = null

    // Disable relay controls and clear their displayed states
    document.querySelectorAll('.channel-command').forEach(button => {
      button.disabled = true
    })

    for (const channel of ['ch1', 'ch2']) {
      const badge = $(`${channel}-state`)
      badge.textContent = 'Unknown'
      badge.className = 'badge neutral'
    }

    $('connect-btn').disabled = false
    $('disconnect-btn').disabled = true
    setStatus('Broker disconnected', 'bad')
  })
}

// connect the dashboard buttons
$('connect-btn').addEventListener('click', connect)

// Close the connection if a client exists
$('disconnect-btn').addEventListener('click', () => client?.end(true))

// Remove all entries from the Event Log  
$('clear-log').addEventListener('click', () => $('event-log').replaceChildren())


// Draw empty axes using the same limits used for live updates
drawChannelHistory('ch1')
drawChannelHistory('ch2')
updateWaveforms('ch1', null)
updateWaveforms('ch2', null)

// Publish a command when a relay button is clicked
document.querySelectorAll('.channel-command').forEach(button => {
  button.addEventListener('click', () => {
    if (!client?.connected) {
      $('notice').textContent = 'Connect to the broker first.'
      return
    }

    if (testingRuns[button.dataset.channel]) {
      testingElement(button.dataset.channel, 'status').textContent = 'Stop the sequence before controlling this channel manually.'
      return
    }
    const channel = button.dataset.channel
    const command = button.dataset.enabled === 'true' ? '1' : '0'

    client.publish(
      `command/${channel}`,
      command,
      { retain: false, qos: 0 },
      error => {
        if (error) {
          log(`Could not send command: ${error.message}`)
          return
        }

        log(`${channel.toUpperCase()} command sent: ${command}`)
      }
    )
  })
})

// relay sequence: each row holds a state for N seconds
const testingChannels = ['ch1', 'ch2']
const testingRuns = { ch1: null, ch2: null }
const testingTimers = { ch1: null, ch2: null }
const testingBusy = { ch1: false, ch2: false }
const routineApiBase = 'https://monitor.fla.mx/api'
const testingElement = (channel, part) => $(`testing-${channel}-${part}`)

function addTestingRow(channel, seconds = 5, state = '1') {
  const row = document.createElement('tr')
  row.innerHTML = `<td><input class="testing-time" type="number" min="0.001" max="86400" step="0.001" value="5" aria-label="Duration in seconds" required></td>
    <td><select class="testing-state" aria-label="Relay state"><option value="1">On</option><option value="0">Off</option></select></td>
    <td><button type="button" class="secondary">Delete</button></td>`
  row.querySelector('input').value = seconds
  row.querySelector('select').value = state
  row.querySelector('button').addEventListener('click', () => row.remove())
  testingElement(channel, 'rows').append(row)
}

function lockTesting(channel) {
  const locked = Boolean(testingRuns[channel] || testingBusy[channel])
  $(`testing-${channel}`).querySelectorAll('input, select, button').forEach(element => {
    element.disabled = locked
  })
  testingElement(channel, 'stop').disabled = !testingRuns[channel]
}

function readTestingSteps(channel) {
  const rows = [...testingElement(channel, 'rows').rows]
  if (!rows.length) throw new Error('Add at least one row.')
  return rows.map(row => {
    const input = row.querySelector('input')
    if (!input.reportValidity()) throw new Error('Check the row durations.')
    return { seconds: Number(input.value), state: row.querySelector('select').value }
  })
}

// Local cancellation also works if the MQTT connection is lost
function stopTesting(channel, sendOff = true, reason = 'Stopped') {
  const run = testingRuns[channel]
  if (!run) return
  testingRuns[channel] = null
  clearTimeout(testingTimers[channel])
  testingTimers[channel] = null
  testingElement(channel, 'rows').querySelectorAll('tr').forEach(row => row.classList.remove('active'))
  lockTesting(channel)
  const status = testingElement(channel, 'status')
  if (sendOff && client?.connected) {
    status.textContent = `${reason}. Sending Off to ${channel.toUpperCase()}; check the state indicator.`
    try {
      client.publish(`command/${channel}`, '0', { retain: false, qos: 0 }, error => {
        if (testingRuns[channel]) return
        status.textContent = error
          ? `Could not send Off: ${error.message}`
          : `${reason}. Off command sent to ${channel.toUpperCase()}; check the state indicator.`
      })
    } catch (error) {
      status.textContent = `Could not send Off: ${error.message}`
    }
  } else {
    status.textContent = 'Connection lost. Sequence cancelled; relay state is unknown and Off could not be sent.'
  }
  log(`Testing ${channel.toUpperCase()}: ${reason}`)
}

function runTestingStep(run, index) {
  const channel = run.channel
  if (testingRuns[channel] !== run) return
  if (!client?.connected) return stopTesting(channel, false)
  if (index === run.steps.length) {
    run.completed += 1
    if (run.completed >= run.repetitions) return stopTesting(channel, true, `Completed ${run.repetitions} execution(s)`)
    index = 0
  }
  const step = run.steps[index]
  testingElement(channel, 'rows').querySelectorAll('tr').forEach((row, i) => row.classList.toggle('active', i === index))
  testingElement(channel, 'status').textContent = `${channel.toUpperCase()} · Execution ${run.completed + 1}/${run.repetitions} · Row ${index + 1}/${run.steps.length} · ${step.state === '1' ? 'On' : 'Off'} · ${step.seconds} s`
  try {
    client.publish(`command/${channel}`, step.state, { retain: false, qos: 0 }, error => {
      if (testingRuns[channel] !== run) return
      if (error) return stopTesting(channel, true, 'Publish failed')
      testingTimers[channel] = setTimeout(() => runTestingStep(run, index + 1), step.seconds * 1000)
    })
  } catch (error) {
    stopTesting(channel, true, `Publish failed: ${error.message}`)
  }
}

async function routineRequest(path, options = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(`${routineApiBase}${path}`, { ...options, signal: controller.signal })
    if (!response.ok) throw new Error(`Routine API: HTTP ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

async function refreshTestingRoutines(channel, selected = '') {
  const data = await routineRequest('/sequences')
  if (!Array.isArray(data.sequences) || data.sequences.some(name => typeof name !== 'string')) {
    throw new Error('Invalid routine list received.')
  }
  const select = testingElement(channel, 'saved')
  const previous = selected || select.value
  const prefix = `${channel}__`
  select.replaceChildren(new Option('Select a routine', ''))
  data.sequences.filter(name => name.startsWith(prefix)).sort().forEach(name => {
    select.add(new Option(name.slice(prefix.length), name))
  })
  if ([...select.options].some(option => option.value === previous)) select.value = previous
}

async function withTestingApi(channel, action) {
  if (testingRuns[channel] || testingBusy[channel]) return
  testingBusy[channel] = true
  lockTesting(channel)
  try {
    await action()
  } catch (error) {
    testingElement(channel, 'status').textContent = error.name === 'AbortError'
      ? 'Routine API timed out. Try again.' : error.message
  } finally {
    testingBusy[channel] = false
    lockTesting(channel)
  }
}

function readTestingRepetitions(channel) {
  const input = testingElement(channel, 'repetitions')
  const count = Number(input.value)
  if (!input.reportValidity() || !Number.isInteger(count) || count < 1 || count > 1000) {
    throw new Error('Total executions must be a whole number from 1 to 1000.')
  }
  return count
}

// Store finite repetitions as ordinary periods for the existing API.
function encodeRoutine(steps, repetitions) {
  if (steps.length * repetitions > 10000) throw new Error('Save supports up to 10,000 total steps. Reduce rows or executions.')
  const periods = []
  for (let i = 0; i < repetitions; i += 1) {
    steps.forEach(step => periods.push({ state: step.state === '1' ? 'ON' : 'OFF', duration_ms: Math.round(step.seconds * 1000) }))
  }
  return { cyclic: false, periods }
}

function decodeRoutine(data) {
  if (!data || typeof data.cyclic !== 'boolean' || !Array.isArray(data.periods) || !data.periods.length) {
    throw new Error('Invalid routine received; current rows were kept.')
  }
  const steps = data.periods.map(period => {
    if (!period || !['ON', 'OFF'].includes(period.state) || !Number.isInteger(period.duration_ms)
      || period.duration_ms < 1 || period.duration_ms > 86400000) {
      throw new Error('Invalid routine period; current rows were kept.')
    }
    return { seconds: period.duration_ms / 1000, state: period.state === 'ON' ? '1' : '0' }
  })
  // Find the shortest exact repeating block; equivalent routines may be compacted.
  const prefix = new Array(steps.length).fill(0)
  const equal = (a, b) => a.state === b.state && a.seconds === b.seconds
  for (let i = 1; i < steps.length; i += 1) {
    let j = prefix[i - 1]
    while (j > 0 && !equal(steps[i], steps[j])) j = prefix[j - 1]
    if (equal(steps[i], steps[j])) j += 1
    prefix[i] = j
  }
  const length = steps.length - prefix[steps.length - 1]
  const count = steps.length % length === 0 ? steps.length / length : 1
  if (data.cyclic) return { steps, repetitions: 1 }
  return count <= 1000
    ? { steps: steps.slice(0, steps.length / count), repetitions: count }
    : { steps, repetitions: 1 }
}

testingChannels.forEach(channel => {
  testingElement(channel, 'add').addEventListener('click', () => addTestingRow(channel))
  testingElement(channel, 'stop').addEventListener('click', () => stopTesting(channel))
  testingElement(channel, 'play').addEventListener('click', () => {
    if (testingRuns[channel] || testingBusy[channel]) return
    const status = testingElement(channel, 'status')
    if (!client?.connected) {
      status.textContent = 'Connect to the broker first.'
      return
    }
    try {
      const steps = readTestingSteps(channel)
      const run = { channel, repetitions: readTestingRepetitions(channel), completed: 0, steps }
      testingRuns[channel] = run
      lockTesting(channel)
      log(`Testing ${channel.toUpperCase()}: started`)
      runTestingStep(run, 0)
    } catch (error) {
      status.textContent = error.message
    }
  })
  testingElement(channel, 'refresh').addEventListener('click', () => withTestingApi(channel, async () => {
    await refreshTestingRoutines(channel)
    testingElement(channel, 'status').textContent = 'Routine list updated.'
  }))
  testingElement(channel, 'save').addEventListener('click', () => withTestingApi(channel, async () => {
    const name = testingElement(channel, 'name').value.trim()
    if (!name || name.length > 80 || !/^[\p{L}\p{N} _.-]+$/u.test(name)) {
      throw new Error('Use a routine name of 1–80 letters, numbers, spaces, _, . or -.')
    }
    const steps = readTestingSteps(channel)
    const repetitions = readTestingRepetitions(channel)
    const routine = encodeRoutine(steps, repetitions)
    const key = `${channel}__${name}`
    await refreshTestingRoutines(channel)
    const exists = [...testingElement(channel, 'saved').options].some(option => option.value === key)
    if (exists && !window.confirm(`Replace routine "${name}" for ${channel.toUpperCase()}?`)) return
    await routineRequest(`/sequences/${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(routine),
    })
    testingElement(channel, 'status').textContent = `Routine "${name}" saved for ${channel.toUpperCase()}.`
    try {
      await refreshTestingRoutines(channel, key)
    } catch (error) {
      testingElement(channel, 'status').textContent += ' Refresh list to see it.'
    }
  }))
  testingElement(channel, 'load').addEventListener('click', () => withTestingApi(channel, async () => {
    const key = testingElement(channel, 'saved').value
    if (!key || !key.startsWith(`${channel}__`)) throw new Error('Select a saved routine first.')
    const data = await routineRequest(`/sequences/${encodeURIComponent(key)}`)
    const { steps, repetitions } = decodeRoutine(data)
    testingElement(channel, 'rows').replaceChildren()
    steps.forEach(step => addTestingRow(channel, step.seconds, step.state))
    testingElement(channel, 'repetitions').value = repetitions
    testingElement(channel, 'name').value = key.slice(`${channel}__`.length)
    testingElement(channel, 'status').textContent = data.cyclic
      ? 'Legacy cyclic routine loaded as one execution. Set total executions before Play.'
      : `Routine loaded: ${repetitions} execution(s). Press Play to start.`
  }))
  addTestingRow(channel, 5, '1')
  addTestingRow(channel, 5, '0')
  withTestingApi(channel, () => refreshTestingRoutines(channel))
})

// Warn before leaving: closing the page cannot guarantee an Off delivery
window.addEventListener('beforeunload', event => {
  if (!testingChannels.some(channel => testingRuns[channel])) return
  event.preventDefault()
  event.returnValue = ''
})
