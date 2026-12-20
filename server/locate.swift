// Local text boxes give the vision model precise anchors on small annotations.
import Foundation
import Vision
let input = FileHandle.standardInput.readDataToEndOfFile()
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false
request.recognitionLanguages = ["en-US"]
request.minimumTextHeight = 0.006
try VNImageRequestHandler(data:input, options:[:]).perform([request])
let rows: [[String:Any]] = (request.results ?? []).compactMap { result in
    guard let t = result.topCandidates(1).first else { return nil }
    let b = result.boundingBox
    return ["raw": t.string, "box": [b.minX, 1-b.maxY, b.maxX, 1-b.minY], "score": t.confidence]
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:rows))
